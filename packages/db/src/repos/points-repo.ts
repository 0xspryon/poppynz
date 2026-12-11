import * as PgDrizzle from '@effect/sql-drizzle/Pg';
import * as SqlClient from '@effect/sql/SqlClient';
import type { SqlError } from '@effect/sql/SqlError';
import { and, desc, eq, sql } from 'drizzle-orm';
import { Context, Effect, Layer } from 'effect';
import { DrizzleLive } from '../effect-db';
import { pointsLedger, pointsRedemption, user } from '../schema';

export type PointsLedgerEntry = {
  id: string;
  userId: string;
  points: number;
  kind: string;
  sourceKey: string;
  note: string | null;
  createdAt: Date;
};

export type PointsRedemptionRow = {
  id: string;
  userId: string;
  rewardKey: string;
  points: number;
  status: string;
  note: string | null;
  handledAt: Date | null;
  createdAt: Date;
};

export type PointsRedemptionWithUser = PointsRedemptionRow & {
  user: { name: string; email: string; role: string | null };
  balance: number;
};

export type RedeemResult =
  | { ok: true; redemption: PointsRedemptionRow; balance: number }
  | { ok: false; reason: 'insufficient'; balance: number };

export type ResolveResult =
  | { ok: true; redemption: PointsRedemptionRow }
  | { ok: false; reason: 'not_found' | 'already_handled' };

export type AdjustResult =
  | { ok: true; balance: number }
  | { ok: false; reason: 'user_not_found' | 'would_go_negative'; balance: number };

/** What the award sweep is told; the rules themselves live in @repo/points. */
export type AwardPaidHoursInput = {
  /** Sessions must have ended at or before this time. */
  endedBy: Date;
  /** Sessions that ended before this time earn nothing. */
  programStart: Date;
  pointsPerHour: number;
};

export type AwardReferralBonusesInput = AwardPaidHoursInput & {
  bonusPoints: number;
  qualifyingMinutes: number;
};

export type AwardWaitlistSignupsInput = {
  /** Accounts made before this time earn nothing. */
  programStart: Date;
  points: number;
};

export type AwardReferralSignupsInput = {
  /** Accounts made before this time earn nothing. */
  programStart: Date;
  points: number;
  /** Most sign-ups one inviter is paid for, so made-up accounts can't farm points. */
  limitPerInviter: number;
};

export type AwardProfileApprovalsInput = {
  /** Profiles first submitted before this time earn nothing. */
  programStart: Date;
  points: number;
  /** Extra, when the profile was submitted within `fastDays` of signing up. */
  fastPoints: number;
  fastDays: number;
};

export class PointsRepo extends Context.Tag('@repo/db/PointsRepo')<
  PointsRepo,
  {
    balance: (userId: string) => Effect.Effect<number, SqlError>;
    /** Newest first. */
    listEntries: (userId: string, limit: number) => Effect.Effect<Array<PointsLedgerEntry>, SqlError>;
    /** Newest first. */
    listRedemptions: (userId: string) => Effect.Effect<Array<PointsRedemptionRow>, SqlError>;
    /** Spends the points and records the request, or refuses if the balance
     * is too low. Serialised per person, so two requests can't both spend
     * the same points. */
    redeem: (input: {
      userId: string;
      rewardKey: string;
      points: number;
    }) => Effect.Effect<RedeemResult, SqlError>;
    /** Admins: requests with this status, oldest first. */
    listRedemptionsByStatus: (
      status: string
    ) => Effect.Effect<Array<PointsRedemptionWithUser>, SqlError>;
    /** Admins: mark a requested reward fulfilled, or cancel it and give the
     * points back. Only a `requested` redemption can be handled. */
    resolveRedemption: (input: {
      id: string;
      action: 'fulfil' | 'cancel';
      adminUserId: string;
      note: string | null;
    }) => Effect.Effect<ResolveResult, SqlError>;
    /** Admins: add or remove points by hand. Never takes a balance below 0. */
    adjust: (input: {
      userId: string;
      points: number;
      note: string;
      adminUserId: string;
    }) => Effect.Effect<AdjustResult, SqlError>;
    /** Awards points to the family and the helper for each paid, settled
     * session not yet awarded. Safe to run any number of times. */
    awardPaidHours: (input: AwardPaidHoursInput) => Effect.Effect<number, SqlError>;
    /** Awards each referrer once, when the person they referred reaches the
     * qualifying paid minutes. Safe to run any number of times. */
    awardReferralBonuses: (input: AwardReferralBonusesInput) => Effect.Effect<number, SqlError>;
    /** Welcomes each person who joined the daycare waitlist before making a
     * family or helper account with that verified email. Once per person;
     * safe to run any number of times. */
    awardWaitlistSignups: (input: AwardWaitlistSignupsInput) => Effect.Effect<number, SqlError>;
    /** Pays the first inviter when someone they invited makes a verified
     * family or helper account, up to a limit per inviter. Safe to re-run. */
    awardReferralSignups: (input: AwardReferralSignupsInput) => Effect.Effect<number, SqlError>;
    /** Pays a family or helper once their profile is approved, plus a bonus
     * when they submitted it quickly after signing up. Safe to re-run. */
    awardProfileApprovals: (input: AwardProfileApprovalsInput) => Effect.Effect<number, SqlError>;
  }
>() {}

const balanceOf = (rows: ReadonlyArray<{ total: number | string | null }>) =>
  Number(rows[0]?.total ?? 0);

/**
 * A session is paid when it was completed and its money was collected: with
 * its cycle (captured), or on its own payment (an extra session, charged).
 * Disputed, cancelled and suspended sessions never qualify.
 */
const paidSessionsSql = `
  select cs.id as session_id,
         c.family_user_id,
         c.provider_user_id,
         cs.elapsed_minutes
    from app_db.contract_sessions cs
    join app_db.contracts c on c.id = cs.contract_id
    join app_db.contract_cycles cc on cc.id = cs.cycle_id
   where cs.status = 'completed'
     and cs.elapsed_minutes > 0
     and cs.ends_at >= ($1::timestamptz at time zone 'UTC')
     and cs.ends_at <= ($2::timestamptz at time zone 'UTC')
     and (
       (cs.charge_route = 'cycle' and cc.status = 'captured')
       or (cs.charge_route = 'separate' and exists (
             select 1 from app_db.contract_extra_sessions es
              where es.session_id = cs.id and es.status = 'charged'))
     )`;

/** $1 program start, $2 ended by (ISO strings), $3 points per hour. */
export const awardPaidHoursSql = `with paid as (${paidSessionsSql}),
                  awards as (
                    select family_user_id as user_id, session_id, elapsed_minutes from paid
                    union all
                    select provider_user_id as user_id, session_id, elapsed_minutes from paid
                  ),
                  inserted as (
                    insert into app_db.points_ledger (user_id, points, kind, source_key)
                    select user_id,
                           floor(elapsed_minutes * $3::numeric / 60)::int,
                           'paid_hours',
                           'hours:' || session_id || ':' || user_id
                      from awards
                     where floor(elapsed_minutes * $3::numeric / 60) > 0
                    on conflict (source_key) do nothing
                    returning 1
                  )
             select count(*)::int as inserted from inserted`;

/** $1 program start, $2 ended by (ISO strings), $3 bonus points, $4 qualifying minutes. */
export const awardReferralBonusesSql = `with paid as (${paidSessionsSql}),
                  minutes as (
                    select user_id, sum(elapsed_minutes) as total from (
                      select family_user_id as user_id, elapsed_minutes from paid
                      union all
                      select provider_user_id as user_id, elapsed_minutes from paid
                    ) per_user
                    group by user_id
                  ),
                  -- Only the first person who invited them earns the bonus.
                  first_referral as (
                    select distinct on (r.referred_user_id) r.referred_user_id, r.referrer_user_id
                      from app_db.referral r
                     where r.referred_user_id is not null
                       and r.referred_user_id <> r.referrer_user_id
                     order by r.referred_user_id, r.created_at, r.id
                  ),
                  inserted as (
                    insert into app_db.points_ledger (user_id, points, kind, source_key)
                    select f.referrer_user_id, $3::int, 'referral_bonus', 'referral:' || f.referred_user_id
                      from first_referral f
                      join minutes m on m.user_id = f.referred_user_id
                     where m.total >= $4
                    on conflict (source_key) do nothing
                    returning 1
                  )
             select count(*)::int as inserted from inserted`;

/** $1 program start (ISO string), $2 points. The waitlist entry must come
 * first: they came to Poppynz from the list. */
export const awardWaitlistSignupsSql = `with joined as (
                    select u.id as user_id
                      from app_db."user" u
                     where u.email_verified
                       and coalesce(u.banned, false) = false
                       and u.role in ('family', 'service-provider')
                       and u.created_at >= ($1::timestamptz at time zone 'UTC')
                       and exists (
                         select 1 from app_db.daycare_waitlist w
                          where w.deleted_at is null
                            and lower(w.email) = lower(u.email)
                            and w.created_at <= u.created_at)
                  ),
                  inserted as (
                    insert into app_db.points_ledger (user_id, points, kind, source_key)
                    select user_id, $2::int, 'waitlist_signup', 'waitlist:' || user_id
                      from joined
                    on conflict (source_key) do nothing
                    returning 1
                  )
             select count(*)::int as inserted from inserted`;

/** $1 program start (ISO string), $2 points, $3 limit per inviter. Only the
 * first person who invited someone is paid, and only for real accounts:
 * verified, not banned, a family or a helper. */
export const awardReferralSignupsSql = `with first_referral as (
                    select distinct on (r.referred_user_id) r.referred_user_id, r.referrer_user_id
                      from app_db.referral r
                     where r.referred_user_id is not null
                       and r.referred_user_id <> r.referrer_user_id
                     order by r.referred_user_id, r.created_at, r.id
                  ),
                  ranked as (
                    select f.referrer_user_id, u.id as referred_user_id,
                           row_number() over (
                             partition by f.referrer_user_id order by u.created_at, u.id
                           ) as n
                      from first_referral f
                      join app_db."user" u on u.id = f.referred_user_id
                      join app_db."user" inviter on inviter.id = f.referrer_user_id
                     where u.email_verified
                       and coalesce(u.banned, false) = false
                       and u.role in ('family', 'service-provider')
                       and u.created_at >= ($1::timestamptz at time zone 'UTC')
                       and coalesce(inviter.banned, false) = false
                  ),
                  inserted as (
                    insert into app_db.points_ledger (user_id, points, kind, source_key)
                    select referrer_user_id, $2::int, 'referral_signup', 'referral-signup:' || referred_user_id
                      from ranked
                     where n <= $3
                    on conflict (source_key) do nothing
                    returning 1
                  )
             select count(*)::int as inserted from inserted`;

/** $1 program start (ISO string), $2 points, $3 fast bonus, $4 fast days.
 * Paid on approval, so an empty profile sent in to collect points earns
 * nothing; "fast" is measured from sign-up to the first submission. */
export const awardProfileApprovalsSql = `with approved as (
                    select u.id as user_id, u.created_at as signed_up_at,
                           (select min(r.created_at) from app_db.approval_requests r
                             where r.user_id = u.id) as submitted_at
                      from app_db."user" u
                     where coalesce(u.banned, false) = false
                       and u.role in ('family', 'service-provider')
                       and exists (
                         select 1 from app_db.approvals a
                          where a.user_id = u.id and a.status = 'approved')
                  ),
                  eligible as (
                    select * from approved
                     where submitted_at >= ($1::timestamptz at time zone 'UTC')
                  ),
                  earned as (
                    select user_id, $2::int as points, 'profile_approved' as kind,
                           'profile:' || user_id as source_key
                      from eligible
                    union all
                    select user_id, $3::int, 'profile_fast', 'profile-fast:' || user_id
                      from eligible
                     where submitted_at <= signed_up_at + make_interval(days => $4::int)
                  ),
                  inserted as (
                    insert into app_db.points_ledger (user_id, points, kind, source_key)
                    select user_id, points, kind, source_key from earned
                    on conflict (source_key) do nothing
                    returning 1
                  )
             select count(*)::int as inserted from inserted`;

export const PointsRepoLive = Layer.effect(
  PointsRepo,
  Effect.gen(function* () {
    const db = yield* PgDrizzle.PgDrizzle;
    const sqlClient = yield* SqlClient.SqlClient;

    const balance = (userId: string) =>
      db
        .select({ total: sql<string>`coalesce(sum(${pointsLedger.points}), 0)` })
        .from(pointsLedger)
        .where(eq(pointsLedger.userId, userId))
        .pipe(Effect.map(balanceOf));

    /** Locks the person's user row for the rest of the transaction, so
     * balance checks and spends for one person happen one at a time. */
    const lockUser = (userId: string) =>
      db
        .select({ id: user.id })
        .from(user)
        .where(eq(user.id, userId))
        .for('update')
        .pipe(Effect.map((rows) => rows.length > 0));

    const toRedemption = (row: typeof pointsRedemption.$inferSelect): PointsRedemptionRow => ({
      id: row.id,
      userId: row.userId,
      rewardKey: row.rewardKey,
      points: row.points,
      status: row.status,
      note: row.note,
      handledAt: row.handledAt,
      createdAt: row.createdAt
    });

    return {
      balance,
      listEntries: (userId, limit) =>
        db
          .select({
            id: pointsLedger.id,
            userId: pointsLedger.userId,
            points: pointsLedger.points,
            kind: pointsLedger.kind,
            sourceKey: pointsLedger.sourceKey,
            note: pointsLedger.note,
            createdAt: pointsLedger.createdAt
          })
          .from(pointsLedger)
          .where(eq(pointsLedger.userId, userId))
          .orderBy(desc(pointsLedger.createdAt), desc(pointsLedger.id))
          .limit(limit),
      listRedemptions: (userId) =>
        db
          .select()
          .from(pointsRedemption)
          .where(eq(pointsRedemption.userId, userId))
          .orderBy(desc(pointsRedemption.createdAt))
          .pipe(Effect.map((rows) => rows.map(toRedemption))),
      redeem: ({ userId, rewardKey, points }) =>
        sqlClient.withTransaction(
          Effect.gen(function* () {
            yield* lockUser(userId);
            const current = yield* balance(userId);
            if (current < points) {
              return { ok: false as const, reason: 'insufficient' as const, balance: current };
            }
            const [row] = yield* db
              .insert(pointsRedemption)
              .values({ userId, rewardKey, points })
              .returning();
            yield* db.insert(pointsLedger).values({
              userId,
              points: -points,
              kind: 'redemption',
              sourceKey: `redemption:${row!.id}`
            });
            return {
              ok: true as const,
              redemption: toRedemption(row!),
              balance: current - points
            };
          })
        ),
      listRedemptionsByStatus: (status) =>
        db
          .select({
            redemption: pointsRedemption,
            name: user.name,
            email: user.email,
            role: user.role,
            balance: sql<string>`(select coalesce(sum(pl.points), 0) from app_db.points_ledger pl where pl.user_id = ${pointsRedemption.userId})`
          })
          .from(pointsRedemption)
          .innerJoin(user, eq(user.id, pointsRedemption.userId))
          .where(eq(pointsRedemption.status, status))
          .orderBy(pointsRedemption.createdAt)
          .pipe(
            Effect.map((rows) =>
              rows.map((row) => ({
                ...toRedemption(row.redemption),
                user: { name: row.name, email: row.email, role: row.role ?? null },
                balance: Number(row.balance)
              }))
            )
          ),
      resolveRedemption: ({ id, action, adminUserId, note }) =>
        sqlClient.withTransaction(
          Effect.gen(function* () {
            const [current] = yield* db
              .select()
              .from(pointsRedemption)
              .where(eq(pointsRedemption.id, id))
              .for('update');
            if (!current) return { ok: false as const, reason: 'not_found' as const };
            if (current.status !== 'requested') {
              return { ok: false as const, reason: 'already_handled' as const };
            }
            const handledAt = new Date();
            const [updated] = yield* db
              .update(pointsRedemption)
              .set({
                status: action === 'fulfil' ? 'fulfilled' : 'cancelled',
                note,
                handledByUserId: adminUserId,
                handledAt
              })
              .where(and(eq(pointsRedemption.id, id), eq(pointsRedemption.status, 'requested')))
              .returning();
            if (action === 'cancel') {
              yield* db.insert(pointsLedger).values({
                userId: current.userId,
                points: current.points,
                kind: 'redemption_refund',
                sourceKey: `redemption-refund:${current.id}`,
                note,
                createdByUserId: adminUserId
              });
            }
            return { ok: true as const, redemption: toRedemption(updated!) };
          })
        ),
      adjust: ({ userId, points, note, adminUserId }) =>
        sqlClient.withTransaction(
          Effect.gen(function* () {
            const exists = yield* lockUser(userId);
            if (!exists) {
              return { ok: false as const, reason: 'user_not_found' as const, balance: 0 };
            }
            const current = yield* balance(userId);
            if (current + points < 0) {
              return { ok: false as const, reason: 'would_go_negative' as const, balance: current };
            }
            yield* db.insert(pointsLedger).values({
              userId,
              points,
              kind: 'adjustment',
              sourceKey: `adjustment:${crypto.randomUUID()}`,
              note,
              createdByUserId: adminUserId
            });
            return { ok: true as const, balance: current + points };
          })
        ),
      awardPaidHours: ({ endedBy, programStart, pointsPerHour }) =>
        sqlClient
          .unsafe<{ inserted: number }>(
            awardPaidHoursSql,
            [programStart.toISOString(), endedBy.toISOString(), pointsPerHour]
          )
          .pipe(Effect.map((rows) => Number(rows[0]?.inserted ?? 0))),
      awardReferralBonuses: ({ endedBy, programStart, bonusPoints, qualifyingMinutes }) =>
        sqlClient
          .unsafe<{ inserted: number }>(
            awardReferralBonusesSql,
            [programStart.toISOString(), endedBy.toISOString(), bonusPoints, qualifyingMinutes]
          )
          .pipe(Effect.map((rows) => Number(rows[0]?.inserted ?? 0))),
      awardWaitlistSignups: ({ programStart, points }) =>
        sqlClient
          .unsafe<{ inserted: number }>(awardWaitlistSignupsSql, [programStart.toISOString(), points])
          .pipe(Effect.map((rows) => Number(rows[0]?.inserted ?? 0))),
      awardReferralSignups: ({ programStart, points, limitPerInviter }) =>
        sqlClient
          .unsafe<{ inserted: number }>(awardReferralSignupsSql, [
            programStart.toISOString(),
            points,
            limitPerInviter
          ])
          .pipe(Effect.map((rows) => Number(rows[0]?.inserted ?? 0))),
      awardProfileApprovals: ({ programStart, points, fastPoints, fastDays }) =>
        sqlClient
          .unsafe<{ inserted: number }>(awardProfileApprovalsSql, [
            programStart.toISOString(),
            points,
            fastPoints,
            fastDays
          ])
          .pipe(Effect.map((rows) => Number(rows[0]?.inserted ?? 0)))
    };
  })
);

export const PointsRepoDefault = PointsRepoLive.pipe(Layer.provide(DrizzleLive));

export const makePointsRepoTest = (implementation: Partial<Context.Tag.Service<PointsRepo>>) =>
  Layer.succeed(PointsRepo, {
    balance: () => Effect.succeed(0),
    listEntries: () => Effect.succeed([]),
    listRedemptions: () => Effect.succeed([]),
    redeem: () => Effect.die('redeem not stubbed'),
    listRedemptionsByStatus: () => Effect.succeed([]),
    resolveRedemption: () => Effect.die('resolveRedemption not stubbed'),
    adjust: () => Effect.die('adjust not stubbed'),
    awardPaidHours: () => Effect.succeed(0),
    awardReferralBonuses: () => Effect.succeed(0),
    awardWaitlistSignups: () => Effect.succeed(0),
    awardReferralSignups: () => Effect.succeed(0),
    awardProfileApprovals: () => Effect.succeed(0),
    ...implementation
  });
