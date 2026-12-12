import * as PgDrizzle from '@effect/sql-drizzle/Pg';
import { SqlClient } from '@effect/sql';
import type { SqlError } from '@effect/sql/SqlError';
import { desc, eq } from 'drizzle-orm';
import { Context, Effect, Layer } from 'effect';
import { DrizzleLive } from '../effect-db';
import { onboardingOutreach, onboardingReminder, user } from '../schema';

/**
 * One family or helper as the admin onboarding page sees them: who they are,
 * the dates they reached each milestone (for the lead-time numbers), the
 * reminder mails they had and the last time an admin reached out.
 */
export type OnboardingApplicantRow = {
  userId: string;
  name: string;
  email: string;
  role: 'family' | 'service-provider';
  firstName: string | null;
  lastName: string | null;
  phoneNumber: string | null;
  banned: boolean;
  signedUpAt: Date;
  lastActiveAt: Date | null;
  /** Their first application sent for review. */
  submittedAt: Date | null;
  /** Their first approval, kept when it is later revoked. */
  approvedAt: Date | null;
  /** When their latest approval was revoked; null while it stands. */
  revokedAt: Date | null;
  /** The end of their first completed session, as a family or a helper. */
  firstCareAt: Date | null;
  remindersSent: number;
  lastReminderAt: Date | null;
  unsubscribedAt: Date | null;
  bouncedAt: Date | null;
  outreachCount: number;
  lastOutreachAt: Date | null;
};

export type OnboardingOutreachEntry = {
  id: string;
  kind: 'reminder_email' | 'logged';
  method: 'phone' | 'text' | 'email' | 'other' | null;
  note: string | null;
  adminName: string | null;
  createdAt: Date;
};

/** What sending a reminder by hand needs about the person. */
export type OnboardingReminderTarget = {
  userId: string;
  email: string;
  name: string;
  firstName: string | null;
  role: 'family' | 'service-provider';
  language: string;
  /** Null when they have no reminder row (see `ensureUnsubscribeToken`). */
  unsubscribeToken: string | null;
  unsubscribedAt: Date | null;
  bouncedAt: Date | null;
};

export class AdminOnboardingRepo extends Context.Tag('@repo/db/AdminOnboardingRepo')<
  AdminOnboardingRepo,
  {
    /** Every family and helper, newest sign-up first. */
    listApplicants: () => Effect.Effect<Array<OnboardingApplicantRow>, SqlError>;
    /** One family or helper, as listed; null for anyone else. */
    findApplicant: (userId: string) => Effect.Effect<OnboardingApplicantRow | null, SqlError>;
    /** Null for an unknown user or one who is not a family or helper. Only
     * reads: looking someone up must not put them on the automatic reminders. */
    findReminderTarget: (
      userId: string
    ) => Effect.Effect<OnboardingReminderTarget | null, SqlError>;
    /** The unsubscribe token a mail to them needs. Someone with no reminder
     * row (a family from before reminders who never came back) gets one with
     * the automatic reminders off, so an admin's mail doesn't start them. */
    ensureUnsubscribeToken: (userId: string) => Effect.Effect<string, SqlError>;
    listOutreach: (userId: string) => Effect.Effect<Array<OnboardingOutreachEntry>, SqlError>;
    recordOutreach: (input: {
      userId: string;
      adminUserId: string;
      kind: 'reminder_email' | 'logged';
      method: 'phone' | 'text' | 'email' | 'other' | null;
      note: string | null;
    }) => Effect.Effect<OnboardingOutreachEntry, SqlError>;
  }
>() {}

/** `filter` narrows the list (it is the one-person lookup's `and u.id = $1`). */
const onboardingApplicantsSql = (filter = '') => `
  select u.id as user_id,
         u.name,
         u.email,
         u.role,
         p.first_name,
         p.last_name,
         u.phone_number,
         coalesce(u.banned, false) as banned,
         u.created_at as signed_up_at,
         r.last_active_at,
         (select min(ar.created_at) from app_db.approval_requests ar where ar.user_id = u.id) as submitted_at,
         -- A row is only ever inserted as an approval; revoking flips its
         -- status, so the first approval is the oldest row whatever it says now.
         (select min(a.created_at) from app_db.approvals a where a.user_id = u.id) as approved_at,
         (select case when a.status = 'rejected' then a.updated_at end
            from app_db.approvals a
           where a.user_id = u.id
           order by a.created_at desc
           limit 1) as revoked_at,
         (select min(cs.ends_at)
            from app_db.contract_sessions cs
            join app_db.contracts c on c.id = cs.contract_id
           where cs.status = 'completed'
             and (c.family_user_id = u.id or c.provider_user_id = u.id)) as first_care_at,
         coalesce(r.reminders_sent, 0) as reminders_sent,
         r.last_reminder_at,
         r.unsubscribed_at,
         r.bounced_at,
         (select count(*) from app_db.onboarding_outreach o where o.user_id = u.id)::int as outreach_count,
         (select max(o.created_at) from app_db.onboarding_outreach o where o.user_id = u.id) as last_outreach_at
    from app_db."user" u
    left join app_db.user_profile p on p.user_id = u.id
    left join app_db.onboarding_reminders r on r.user_id = u.id
   where u.role in ('family', 'service-provider')
     and coalesce(u.is_anonymous, false) = false
     ${filter}
   order by u.created_at desc`;

export const listOnboardingApplicantsSql = onboardingApplicantsSql();
export const findOnboardingApplicantSql = onboardingApplicantsSql('and u.id = $1');

type ApplicantSqlRow = {
  user_id: string;
  name: string;
  email: string;
  role: 'family' | 'service-provider';
  first_name: string | null;
  last_name: string | null;
  phone_number: string | null;
  banned: boolean;
  signed_up_at: Date | string;
  last_active_at: Date | string | null;
  submitted_at: Date | string | null;
  approved_at: Date | string | null;
  revoked_at: Date | string | null;
  first_care_at: Date | string | null;
  reminders_sent: number;
  last_reminder_at: Date | string | null;
  unsubscribed_at: Date | string | null;
  bounced_at: Date | string | null;
  outreach_count: number;
  last_outreach_at: Date | string | null;
};

/** The database stores UTC wall-clock timestamps without a zone. */
const toDate = (value: Date | string | null): Date | null => {
  if (value === null) return null;
  if (value instanceof Date) return value;
  return new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(value) ? value : `${value.replace(' ', 'T')}Z`);
};

export const toApplicantRow = (row: ApplicantSqlRow): OnboardingApplicantRow => ({
  userId: row.user_id,
  name: row.name,
  email: row.email,
  role: row.role,
  firstName: row.first_name,
  lastName: row.last_name,
  phoneNumber: row.phone_number,
  banned: Boolean(row.banned),
  signedUpAt: toDate(row.signed_up_at)!,
  lastActiveAt: toDate(row.last_active_at),
  submittedAt: toDate(row.submitted_at),
  approvedAt: toDate(row.approved_at),
  revokedAt: toDate(row.revoked_at),
  firstCareAt: toDate(row.first_care_at),
  remindersSent: Number(row.reminders_sent),
  lastReminderAt: toDate(row.last_reminder_at),
  unsubscribedAt: toDate(row.unsubscribed_at),
  bouncedAt: toDate(row.bounced_at),
  outreachCount: Number(row.outreach_count),
  lastOutreachAt: toDate(row.last_outreach_at)
});

export const AdminOnboardingRepoLive = Layer.effect(
  AdminOnboardingRepo,
  Effect.gen(function* () {
    const db = yield* PgDrizzle.PgDrizzle;
    const sqlClient = yield* SqlClient.SqlClient;

    const entryOf = (
      row: typeof onboardingOutreach.$inferSelect,
      adminName: string | null
    ): OnboardingOutreachEntry => ({
      id: row.id,
      kind: row.kind as OnboardingOutreachEntry['kind'],
      method: row.method as OnboardingOutreachEntry['method'],
      note: row.note,
      adminName,
      createdAt: row.createdAt
    });

    return {
      listApplicants: () =>
        sqlClient
          .unsafe<ApplicantSqlRow>(listOnboardingApplicantsSql)
          .pipe(Effect.map((rows) => rows.map(toApplicantRow))),

      findApplicant: (userId) =>
        sqlClient
          .unsafe<ApplicantSqlRow>(findOnboardingApplicantSql, [userId])
          .pipe(Effect.map(([row]) => (row ? toApplicantRow(row) : null))),

      findReminderTarget: (userId) =>
        Effect.gen(function* () {
          const [person] = yield* db
            .select({
              id: user.id,
              email: user.email,
              name: user.name,
              role: user.role
            })
            .from(user)
            .where(eq(user.id, userId))
            .limit(1);
          if (!person || (person.role !== 'family' && person.role !== 'service-provider')) {
            return null;
          }
          const [rows, profileRows] = yield* Effect.all([
            db
              .select()
              .from(onboardingReminder)
              .where(eq(onboardingReminder.userId, userId))
              .limit(1),
            sqlClient.unsafe<{ first_name: string | null; language: string | null }>(
              `select p.first_name, coalesce(p.language, 'en') as language
                 from app_db."user" u
                 left join app_db.user_profile p on p.user_id = u.id
                where u.id = $1`,
              [userId]
            )
          ]);
          const reminder = rows[0] ?? null;
          return {
            userId,
            email: person.email,
            name: person.name,
            firstName: profileRows[0]?.first_name ?? null,
            role: person.role,
            language: profileRows[0]?.language ?? 'en',
            unsubscribeToken: reminder?.unsubscribeToken ?? null,
            unsubscribedAt: reminder?.unsubscribedAt ?? null,
            bouncedAt: reminder?.bouncedAt ?? null
          } satisfies OnboardingReminderTarget;
        }),

      ensureUnsubscribeToken: (userId) =>
        Effect.gen(function* () {
          const [person] = yield* db
            .select({ createdAt: user.createdAt })
            .from(user)
            .where(eq(user.id, userId))
            .limit(1);
          // They haven't used the app since they signed up.
          yield* db
            .insert(onboardingReminder)
            .values({
              userId,
              lastActiveAt: person?.createdAt ?? new Date(),
              automaticOffAt: new Date()
            })
            .onConflictDoNothing();
          const [row] = yield* db
            .select({ token: onboardingReminder.unsubscribeToken })
            .from(onboardingReminder)
            .where(eq(onboardingReminder.userId, userId))
            .limit(1);
          return row!.token;
        }),

      listOutreach: (userId) =>
        db
          .select({ row: onboardingOutreach, adminName: user.name })
          .from(onboardingOutreach)
          .leftJoin(user, eq(user.id, onboardingOutreach.adminUserId))
          .where(eq(onboardingOutreach.userId, userId))
          .orderBy(desc(onboardingOutreach.createdAt))
          .pipe(Effect.map((rows) => rows.map(({ row, adminName }) => entryOf(row, adminName)))),

      recordOutreach: ({ userId, adminUserId, kind, method, note }) =>
        Effect.gen(function* () {
          const [row] = yield* db
            .insert(onboardingOutreach)
            .values({ userId, adminUserId, kind, method, note })
            .returning();
          const [admin] = yield* db
            .select({ name: user.name })
            .from(user)
            .where(eq(user.id, adminUserId))
            .limit(1);
          return entryOf(row!, admin?.name ?? null);
        })
    };
  })
);

export const AdminOnboardingRepoDefault = AdminOnboardingRepoLive.pipe(Layer.provide(DrizzleLive));

export const makeAdminOnboardingRepoTest = (
  implementation: Partial<Context.Tag.Service<AdminOnboardingRepo>>
) =>
  Layer.succeed(AdminOnboardingRepo, {
    listApplicants: () => Effect.succeed([]),
    findApplicant: () => Effect.succeed(null),
    findReminderTarget: () => Effect.succeed(null),
    ensureUnsubscribeToken: () => Effect.die('ensureUnsubscribeToken not stubbed'),
    listOutreach: () => Effect.succeed([]),
    recordOutreach: () => Effect.die('recordOutreach not stubbed'),
    ...implementation
  });
