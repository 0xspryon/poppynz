import * as PgDrizzle from '@effect/sql-drizzle/Pg';
import type { SqlError } from '@effect/sql/SqlError';
import { and, eq, gt, inArray, isNotNull, isNull, lt, notExists, or, sql } from 'drizzle-orm';
import { Context, Effect, Layer } from 'effect';
import { DrizzleLive } from '../effect-db';
import {
  approval,
  approvalRequest,
  kycDocument,
  kycDocumentType,
  onboardingReminder,
  safetyVerification,
  session,
  user,
  userProfile
} from '../schema';

export const MAX_ONBOARDING_REMINDERS = 3;

/** An applicant who may be owed a reminder. Nobody who submitted, was ever
 * approved, is banned, unsubscribed, bounced, or had all three is listed. */
export type OnboardingReminderCandidate = {
  userId: string;
  email: string;
  name: string;
  role: 'family' | 'service-provider';
  signedUpAt: Date;
  lastActiveAt: Date;
  remindersSent: number;
  lastReminderAt: Date | null;
  readySentAt: Date | null;
  unsubscribeToken: string;
  firstName: string | null;
  language: string;
  latitude: number | null;
  longitude: number | null;
};

/** An uploaded document an admin accepted that its owner was not told about. */
export type DocumentAcceptance = {
  source: 'kyc' | 'safety';
  id: string;
  userId: string;
  email: string;
  name: string;
  role: 'family' | 'service-provider';
  documentName: string;
  acceptedAt: Date;
};

export class OnboardingMailRepo extends Context.Tag('@repo/db/OnboardingMailRepo')<
  OnboardingMailRepo,
  {
    /** The applicant themself used the app. */
    recordActivity: (userId: string, at: Date) => Effect.Effect<void, SqlError>;
    /** Candidates inactive since `inactiveSince`. */
    listReminderCandidates: (
      now: Date,
      inactiveSince: Date
    ) => Effect.Effect<Array<OnboardingReminderCandidate>, SqlError>;
    /** Takes the candidate's next reminder. False when another run took it or
     * they submitted, came back or unsubscribed since the list was read. */
    claimReminder: (
      candidate: OnboardingReminderCandidate,
      input: { now: Date; inactiveSince: Date; ready: boolean }
    ) => Effect.Effect<boolean, SqlError>;
    /** Gives a claimed reminder back after a failed send. */
    releaseReminder: (candidate: OnboardingReminderCandidate) => Effect.Effect<void, SqlError>;
    /** False for an unknown token. */
    unsubscribe: (token: string, at: Date) => Effect.Effect<boolean, SqlError>;
    markBounced: (emails: ReadonlyArray<string>, at: Date) => Effect.Effect<void, SqlError>;
    listUnannouncedAcceptances: (now: Date) => Effect.Effect<Array<DocumentAcceptance>, SqlError>;
    /** Takes these acceptances; returns the ones that were still untaken. */
    claimAcceptances: (
      acceptances: ReadonlyArray<DocumentAcceptance>,
      at: Date
    ) => Effect.Effect<Array<DocumentAcceptance>, SqlError>;
    releaseAcceptances: (
      acceptances: ReadonlyArray<DocumentAcceptance>
    ) => Effect.Effect<void, SqlError>;
  }
>() {}

const notBanned = (now: Date) =>
  or(isNull(user.banned), eq(user.banned, false), lt(user.banExpires, now));

const idsOf = (acceptances: ReadonlyArray<DocumentAcceptance>, source: 'kyc' | 'safety') =>
  acceptances.filter((item) => item.source === source).map((item) => item.id);

export const OnboardingMailRepoLive = Layer.effect(
  OnboardingMailRepo,
  Effect.gen(function* () {
    const db = yield* PgDrizzle.PgDrizzle;

    /** Every reason not to remind somebody, checked when listing candidates
     * and again when claiming. */
    const mayRemind = (now: Date, inactiveSince: Date) =>
      and(
        lt(onboardingReminder.remindersSent, MAX_ONBOARDING_REMINDERS),
        lt(onboardingReminder.lastActiveAt, inactiveSince),
        isNull(onboardingReminder.unsubscribedAt),
        isNull(onboardingReminder.bouncedAt),
        isNull(onboardingReminder.automaticOffAt),
        notExists(
          db
            .select({ one: sql`1` })
            .from(approvalRequest)
            .where(eq(approvalRequest.userId, onboardingReminder.userId))
        ),
        notExists(
          db
            .select({ one: sql`1` })
            .from(approval)
            .where(eq(approval.userId, onboardingReminder.userId))
        ),
        // Nothing goes out while an admin is inside the account.
        notExists(
          db
            .select({ one: sql`1` })
            .from(session)
            .where(
              and(
                eq(session.userId, onboardingReminder.userId),
                isNotNull(session.impersonatedBy),
                gt(session.expiresAt, now)
              )
            )
        )
      );

    const setAcceptancesNotified = (
      acceptances: ReadonlyArray<DocumentAcceptance>,
      at: Date | null
    ) =>
      Effect.gen(function* () {
        const taken = new Set<string>();
        const kycIds = idsOf(acceptances, 'kyc');
        if (kycIds.length > 0) {
          const rows = yield* db
            .update(kycDocument)
            // `updated_at` is the document's own; this is bookkeeping.
            .set({ decisionNotifiedAt: at, updatedAt: sql`${kycDocument.updatedAt}` })
            .where(
              and(
                inArray(kycDocument.id, kycIds),
                eq(kycDocument.status, 'approved'),
                at ? isNull(kycDocument.decisionNotifiedAt) : undefined
              )
            )
            .returning({ id: kycDocument.id });
          rows.forEach((row) => taken.add(row.id));
        }
        const safetyIds = idsOf(acceptances, 'safety');
        if (safetyIds.length > 0) {
          const rows = yield* db
            .update(safetyVerification)
            .set({ decisionNotifiedAt: at, updatedAt: sql`${safetyVerification.updatedAt}` })
            .where(
              and(
                inArray(safetyVerification.id, safetyIds),
                eq(safetyVerification.status, 'verified'),
                at ? isNull(safetyVerification.decisionNotifiedAt) : undefined
              )
            )
            .returning({ id: safetyVerification.id });
          rows.forEach((row) => taken.add(row.id));
        }
        return acceptances.filter((item) => taken.has(item.id));
      });

    return {
      recordActivity: (userId, at) =>
        db
          .insert(onboardingReminder)
          .values({ userId, lastActiveAt: at })
          // Coming back on their own puts them on the automatic reminders,
          // like anyone whose first request creates the row.
          .onConflictDoUpdate({
            target: onboardingReminder.userId,
            set: { lastActiveAt: at, automaticOffAt: null }
          })
          .pipe(Effect.asVoid),

      listReminderCandidates: (now, inactiveSince) =>
        db
          .select({
            userId: onboardingReminder.userId,
            email: user.email,
            name: user.name,
            role: sql<'family' | 'service-provider'>`${user.role}`,
            signedUpAt: user.createdAt,
            lastActiveAt: onboardingReminder.lastActiveAt,
            remindersSent: onboardingReminder.remindersSent,
            lastReminderAt: onboardingReminder.lastReminderAt,
            readySentAt: onboardingReminder.readySentAt,
            unsubscribeToken: onboardingReminder.unsubscribeToken,
            firstName: userProfile.firstName,
            language: userProfile.language,
            latitude: userProfile.latitude,
            longitude: userProfile.longitude
          })
          .from(onboardingReminder)
          .innerJoin(user, eq(user.id, onboardingReminder.userId))
          .innerJoin(userProfile, eq(userProfile.userId, onboardingReminder.userId))
          .where(
            and(
              inArray(user.role, ['family', 'service-provider']),
              notBanned(now),
              mayRemind(now, inactiveSince)
            )
          ),

      claimReminder: (candidate, { now, inactiveSince, ready }) =>
        db
          .update(onboardingReminder)
          .set({
            remindersSent: candidate.remindersSent + 1,
            lastReminderAt: now,
            ...(ready ? { readySentAt: now } : {})
          })
          .where(
            and(
              eq(onboardingReminder.userId, candidate.userId),
              eq(onboardingReminder.remindersSent, candidate.remindersSent),
              mayRemind(now, inactiveSince)
            )
          )
          .returning({ userId: onboardingReminder.userId })
          .pipe(Effect.map((rows) => rows.length === 1)),

      releaseReminder: (candidate) =>
        db
          .update(onboardingReminder)
          .set({
            remindersSent: candidate.remindersSent,
            lastReminderAt: candidate.lastReminderAt,
            readySentAt: candidate.readySentAt
          })
          .where(
            and(
              eq(onboardingReminder.userId, candidate.userId),
              eq(onboardingReminder.remindersSent, candidate.remindersSent + 1)
            )
          )
          .pipe(Effect.asVoid),

      unsubscribe: (token, at) =>
        db
          .update(onboardingReminder)
          .set({ unsubscribedAt: at })
          .where(eq(onboardingReminder.unsubscribeToken, token))
          .returning({ userId: onboardingReminder.userId })
          .pipe(Effect.map((rows) => rows.length === 1)),

      // Upserts: a welcome mail can bounce before the first request is recorded.
      markBounced: (emails, at) =>
        db
          .select({ id: user.id, createdAt: user.createdAt })
          .from(user)
          .where(
            inArray(
              user.email,
              emails.map((email) => email.trim().toLowerCase())
            )
          )
          .pipe(
            Effect.flatMap((rows) =>
              Effect.forEach(rows, (row) =>
                db
                  .insert(onboardingReminder)
                  .values({ userId: row.id, lastActiveAt: row.createdAt, bouncedAt: at })
                  .onConflictDoUpdate({
                    target: onboardingReminder.userId,
                    set: { bouncedAt: at }
                  })
              )
            ),
            Effect.asVoid
          ),

      listUnannouncedAcceptances: (now) =>
        Effect.gen(function* () {
          const documents = yield* db
            .select({
              source: sql<'kyc'>`'kyc'`,
              id: kycDocument.id,
              userId: kycDocument.userId,
              email: user.email,
              name: user.name,
              role: sql<'family' | 'service-provider'>`${kycDocumentType.appliesToRole}`,
              documentName: kycDocumentType.name,
              acceptedAt: kycDocument.reviewedAt
            })
            .from(kycDocument)
            .innerJoin(kycDocumentType, eq(kycDocumentType.id, kycDocument.documentTypeId))
            .innerJoin(user, eq(user.id, kycDocument.userId))
            .where(
              and(
                eq(kycDocument.status, 'approved'),
                eq(kycDocument.source, 'upload'),
                isNotNull(kycDocument.reviewedAt),
                isNull(kycDocument.decisionNotifiedAt),
                isNull(kycDocument.deletedAt),
                notBanned(now)
              )
            );
          const checks = yield* db
            .select({
              source: sql<'safety'>`'safety'`,
              id: safetyVerification.id,
              userId: safetyVerification.userId,
              email: user.email,
              name: user.name,
              role: sql<'family' | 'service-provider'>`${safetyVerification.role}`,
              documentName: kycDocumentType.name,
              acceptedAt: safetyVerification.reviewedAt
            })
            .from(safetyVerification)
            .innerJoin(
              kycDocumentType,
              and(
                // An enum on one side, text on the other.
                sql`${kycDocumentType.appliesToRole}::text = ${safetyVerification.role}::text`,
                eq(kycDocumentType.isSafetyGate, true),
                isNull(kycDocumentType.deletedAt)
              )
            )
            .innerJoin(user, eq(user.id, safetyVerification.userId))
            .where(
              and(
                eq(safetyVerification.status, 'verified'),
                eq(safetyVerification.route, 'uploaded_document'),
                isNotNull(safetyVerification.reviewedAt),
                isNull(safetyVerification.decisionNotifiedAt),
                isNull(safetyVerification.deletedAt),
                notBanned(now)
              )
            );
          return [...documents, ...checks].map((row) => ({
            ...row,
            acceptedAt: row.acceptedAt ?? now
          }));
        }),

      claimAcceptances: (acceptances, at) => setAcceptancesNotified(acceptances, at),
      releaseAcceptances: (acceptances) =>
        setAcceptancesNotified(acceptances, null).pipe(Effect.asVoid)
    };
  })
);

export const OnboardingMailRepoDefault = OnboardingMailRepoLive.pipe(Layer.provide(DrizzleLive));

export const makeOnboardingMailRepoTest = (
  implementation: Partial<Context.Tag.Service<OnboardingMailRepo>>
) =>
  Layer.succeed(OnboardingMailRepo, {
    recordActivity: () => Effect.void,
    listReminderCandidates: () => Effect.succeed([]),
    claimReminder: () => Effect.succeed(true),
    releaseReminder: () => Effect.void,
    unsubscribe: () => Effect.succeed(true),
    markBounced: () => Effect.void,
    listUnannouncedAcceptances: () => Effect.succeed([]),
    claimAcceptances: (acceptances) => Effect.succeed([...acceptances]),
    releaseAcceptances: () => Effect.void,
    ...implementation
  });
