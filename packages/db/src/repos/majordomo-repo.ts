import * as PgDrizzle from '@effect/sql-drizzle/Pg';
import { SqlClient } from '@effect/sql';
import type { SqlError } from '@effect/sql/SqlError';
import { eq, sql } from 'drizzle-orm';
import { Context, Effect, Layer } from 'effect';
import { DrizzleLive } from '../effect-db';
import { majordomo, pointsLedger, user } from '../schema';

export type MajordomoRow = typeof majordomo.$inferSelect;
export type MajordomoStatus = 'applied' | 'declined' | 'active' | 'paused' | 'revoked';

/** The facts about one helper that only the database knows. Approval and
 * the safety verdict come from their own repos. */
export type MajordomoDbFacts = {
  signedUpAt: Date;
  paidMinutes: number;
  agreementsWithCare: number;
  hasDocumentCredential: boolean;
  metOnCall: boolean;
  recentNoShows: number;
  lastCareAt: Date | null;
  fastTracked: boolean;
};

export type MajordomoListRow = MajordomoRow & { name: string; email: string };

export type FastTrackResult =
  | { ok: true; balance: number }
  | { ok: false; reason: 'insufficient'; balance: number }
  | { ok: false; reason: 'already' };

export const fastTrackSourceKey = (userId: string) => `majordomo-fast-track:${userId}`;
export const welcomeSourceKey = (userId: string) => `majordomo-welcome:${userId}`;

/** Ledger kinds that are hugs a person earned (not refunds or admin moves). */
export const EARNED_HUG_KINDS = [
  'paid_hours',
  'referral_bonus',
  'waitlist_signup',
  'referral_signup',
  'profile_approved',
  'profile_fast',
  'majordomo_welcome'
] as const;

export class MajordomoRepo extends Context.Tag('@repo/db/MajordomoRepo')<
  MajordomoRepo,
  {
    find: (userId: string) => Effect.Effect<MajordomoRow | null, SqlError>;
    /** Database facts for one helper, or null if no such helper. */
    facts: (userId: string, cleanRecordDays: number) => Effect.Effect<MajordomoDbFacts | null, SqlError>;
    /** Helpers (not banned, not already Majordomo) with at least this much care. */
    listCandidateIds: (minPaidMinutes: number) => Effect.Effect<Array<string>, SqlError>;
    list: () => Effect.Effect<Array<MajordomoListRow>, SqlError>;
    /** A helper applies (again, after a decline or revoke). Null if they are
     * already applied, active or paused. */
    apply: (userId: string) => Effect.Effect<MajordomoRow | null, SqlError>;
    /** Approve (or re-approve) a helper and pay the welcome hugs once. */
    approve: (input: {
      userId: string;
      adminUserId: string;
      welcomeHugs: number;
    }) => Effect.Effect<MajordomoRow, SqlError>;
    setStatus: (
      userId: string,
      status: MajordomoStatus,
      pausedReason: string | null
    ) => Effect.Effect<MajordomoRow | null, SqlError>;
    /** Spend hugs to skip the tenure wait, once, never below zero. */
    fastTrack: (userId: string, hugs: number) => Effect.Effect<FastTrackResult, SqlError>;
    /** Hugs ever earned (spending doesn't lower it). */
    lifetimeHugs: (userId: string) => Effect.Effect<number, SqlError>;
    /** Which of these users are active Majordomos. */
    activeAmong: (userIds: ReadonlyArray<string>) => Effect.Effect<Set<string>, SqlError>;
  }
>() {}

/** $1 helper id, $2 clean-record days. */
export const majordomoFactsSql = `
  with care as (
    select s.contract_id, s.elapsed_minutes, s.ends_at
      from app_db.contract_sessions s
      join app_db.contracts c on c.id = s.contract_id
     where c.provider_user_id = $1 and s.status = 'completed'
  )
  select u.created_at as signed_up_at,
         coalesce((select sum(elapsed_minutes) from care), 0)::int as paid_minutes,
         (select count(distinct contract_id) from care)::int as agreements_with_care,
         (select max(ends_at) from care) as last_care_at,
         exists (
           select 1 from app_db.kyc_documents d
             join app_db.kyc_document_types t on t.id = d.document_type_id
            where d.user_id = u.id and d.status = 'approved' and d.deleted_at is null
              and (d.expiry_date is null or d.expiry_date > now())
              and (t.name ilike '%first aid%' or t.name ilike '%early childhood%'
                   or t.name ilike '%(ECE)%' or t.name ilike '%personal support%'
                   or t.name ilike '%(PSW)%')
         ) as has_document_credential,
         exists (
           select 1 from app_db.applicant_interviews i
            where i.applicant_user_id = u.id and i.deleted_at is null
         ) as met_on_call,
         (select count(*) from app_db.session_resolutions r
            join app_db.contracts c on c.id = r.contract_id
           where c.provider_user_id = u.id
             and r.recorded_at >= now() - make_interval(days => $2::int)
             and ((r.kind = 'helper_no_show' and r.status in ('confirmed', 'lapsed'))
                  or (r.status = 'decided' and r.decision = 'helper_no_show'))
         )::int as recent_no_shows,
         exists (
           select 1 from app_db.points_ledger l
            where l.source_key = 'majordomo-fast-track:' || u.id
         ) as fast_tracked
    from app_db."user" u
   where u.id = $1`;

/** $1 minimum completed minutes. */
export const majordomoCandidatesSql = `
  select c.provider_user_id as user_id
    from app_db.contract_sessions s
    join app_db.contracts c on c.id = s.contract_id
    join app_db."user" u on u.id = c.provider_user_id
   where s.status = 'completed'
     and u.role = 'service-provider'
     and coalesce(u.banned, false) = false
     and not exists (
       select 1 from app_db.majordomos m
        where m.user_id = c.provider_user_id and m.status in ('applied', 'active', 'paused')
     )
   group by c.provider_user_id
  having sum(s.elapsed_minutes) >= $1`;

export const MajordomoRepoLive = Layer.effect(
  MajordomoRepo,
  Effect.gen(function* () {
    const db = yield* PgDrizzle.PgDrizzle;
    const sqlClient = yield* SqlClient.SqlClient;

    const balance = (userId: string) =>
      db
        .select({ total: sql<string>`coalesce(sum(${pointsLedger.points}), 0)` })
        .from(pointsLedger)
        .where(eq(pointsLedger.userId, userId))
        .pipe(Effect.map((rows) => Number(rows[0]?.total ?? 0)));

    return {
      find: (userId) =>
        db
          .select()
          .from(majordomo)
          .where(eq(majordomo.userId, userId))
          .limit(1)
          .pipe(Effect.map((rows) => rows[0] ?? null)),
      facts: (userId, cleanRecordDays) =>
        sqlClient
          .unsafe<{
            signed_up_at: Date;
            paid_minutes: number;
            agreements_with_care: number;
            last_care_at: Date | null;
            has_document_credential: boolean;
            met_on_call: boolean;
            recent_no_shows: number;
            fast_tracked: boolean;
          }>(majordomoFactsSql, [userId, cleanRecordDays])
          .pipe(
            Effect.map((rows) => {
              const row = rows[0];
              if (!row) return null;
              return {
                signedUpAt: new Date(row.signed_up_at),
                paidMinutes: Number(row.paid_minutes),
                agreementsWithCare: Number(row.agreements_with_care),
                hasDocumentCredential: Boolean(row.has_document_credential),
                metOnCall: Boolean(row.met_on_call),
                recentNoShows: Number(row.recent_no_shows),
                lastCareAt: row.last_care_at ? new Date(row.last_care_at) : null,
                fastTracked: Boolean(row.fast_tracked)
              };
            })
          ),
      listCandidateIds: (minPaidMinutes) =>
        sqlClient
          .unsafe<{ user_id: string }>(majordomoCandidatesSql, [minPaidMinutes])
          .pipe(Effect.map((rows) => rows.map((row) => row.user_id))),
      list: () =>
        db
          .select({ row: majordomo, name: user.name, email: user.email })
          .from(majordomo)
          .innerJoin(user, eq(user.id, majordomo.userId))
          .orderBy(majordomo.createdAt)
          .pipe(Effect.map((rows) => rows.map(({ row, name, email }) => ({ ...row, name, email })))),
      apply: (userId) =>
        Effect.gen(function* () {
          const now = new Date();
          const rows = yield* db
            .insert(majordomo)
            .values({ userId, status: 'applied', appliedAt: now, statusChangedAt: now })
            .onConflictDoUpdate({
              target: majordomo.userId,
              set: { status: 'applied', appliedAt: now, pausedReason: null, statusChangedAt: now },
              where: sql`${majordomo.status} in ('declined', 'revoked')`
            })
            .returning();
          return rows[0] ?? null;
        }),
      approve: ({ userId, adminUserId, welcomeHugs }) =>
        sqlClient.withTransaction(
          Effect.gen(function* () {
            const now = new Date();
            const [row] = yield* db
              .insert(majordomo)
              .values({
                userId,
                status: 'active',
                approvedAt: now,
                approvedByUserId: adminUserId,
                statusChangedAt: now
              })
              .onConflictDoUpdate({
                target: majordomo.userId,
                set: {
                  status: 'active',
                  pausedReason: null,
                  approvedAt: now,
                  approvedByUserId: adminUserId,
                  statusChangedAt: now
                }
              })
              .returning();
            yield* db
              .insert(pointsLedger)
              .values({
                userId,
                points: welcomeHugs,
                kind: 'majordomo_welcome',
                sourceKey: welcomeSourceKey(userId)
              })
              .onConflictDoNothing({ target: pointsLedger.sourceKey });
            return row!;
          })
        ),
      setStatus: (userId, status, pausedReason) =>
        db
          .update(majordomo)
          .set({ status, pausedReason, statusChangedAt: new Date() })
          .where(eq(majordomo.userId, userId))
          .returning()
          .pipe(Effect.map((rows) => rows[0] ?? null)),
      fastTrack: (userId, hugs) =>
        sqlClient.withTransaction(
          Effect.gen(function* () {
            yield* db.select({ id: user.id }).from(user).where(eq(user.id, userId)).for('update');
            const current = yield* balance(userId);
            const inserted = current < hugs
              ? []
              : yield* db
                  .insert(pointsLedger)
                  .values({
                    userId,
                    points: -hugs,
                    kind: 'majordomo_fast_track',
                    sourceKey: fastTrackSourceKey(userId)
                  })
                  .onConflictDoNothing({ target: pointsLedger.sourceKey })
                  .returning({ id: pointsLedger.id });
            if (current < hugs) {
              const done = yield* db
                .select({ id: pointsLedger.id })
                .from(pointsLedger)
                .where(eq(pointsLedger.sourceKey, fastTrackSourceKey(userId)))
                .limit(1);
              return done.length > 0
                ? ({ ok: false, reason: 'already' } as const)
                : ({ ok: false, reason: 'insufficient', balance: current } as const);
            }
            return inserted.length > 0
              ? ({ ok: true, balance: current - hugs } as const)
              : ({ ok: false, reason: 'already' } as const);
          })
        ),
      lifetimeHugs: (userId) =>
        db
          .select({ total: sql<string>`coalesce(sum(${pointsLedger.points}), 0)` })
          .from(pointsLedger)
          .where(
            sql`${pointsLedger.userId} = ${userId} and ${pointsLedger.points} > 0 and ${pointsLedger.kind} in (${sql.join(
              EARNED_HUG_KINDS.map((kind) => sql`${kind}`),
              sql`, `
            )})`
          )
          .pipe(Effect.map((rows) => Number(rows[0]?.total ?? 0))),
      activeAmong: (userIds) =>
        userIds.length === 0
          ? Effect.succeed(new Set<string>())
          : db
              .select({ userId: majordomo.userId })
              .from(majordomo)
              .where(
                sql`${majordomo.status} = 'active' and ${majordomo.userId} in (${sql.join(
                  userIds.map((id) => sql`${id}`),
                  sql`, `
                )})`
              )
              .pipe(Effect.map((rows) => new Set(rows.map((row) => row.userId))))
    };
  })
);

export const MajordomoRepoDefault = MajordomoRepoLive.pipe(Layer.provide(DrizzleLive));

export const makeMajordomoRepoTest = (
  implementation: Partial<Context.Tag.Service<MajordomoRepo>>
) =>
  Layer.succeed(MajordomoRepo, {
    find: () => Effect.succeed(null),
    facts: () => Effect.succeed(null),
    listCandidateIds: () => Effect.succeed([]),
    list: () => Effect.succeed([]),
    apply: () => Effect.succeed(null),
    approve: () => Effect.die('approve not stubbed'),
    setStatus: () => Effect.succeed(null),
    fastTrack: () => Effect.die('fastTrack not stubbed'),
    lifetimeHugs: () => Effect.succeed(0),
    activeAmong: () => Effect.succeed(new Set<string>()),
    ...implementation
  });
