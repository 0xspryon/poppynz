import { OnboardingMailRepo } from '@repo/db';
import { Effect } from 'effect';

/** Reminders look at 24 hours of silence, so a write per request is wasted. */
const RECORD_EVERY_MS = 15 * 60 * 1000;

/**
 * Notes that an applicant used the app, which restarts the onboarding
 * reminders' clock. An admin impersonating them never counts. Best effort: a
 * request never fails or is refused because of it.
 */
export const makeRecordApplicantActivity = (repo: typeof OnboardingMailRepo.Service) => {
  const recordedAt = new Map<string, number>();
  return (
    session: {
      user: { id: string; role?: string | null };
      session: { impersonatedBy?: string | null };
    },
    now: Date = new Date()
  ) =>
    Effect.suspend(() => {
      const { id, role } = session.user;
      if (session.session.impersonatedBy) return Effect.void;
      if (role !== 'family' && role !== 'service-provider') return Effect.void;
      const at = now.getTime();
      const last = recordedAt.get(id);
      if (last !== undefined && at - last < RECORD_EVERY_MS) return Effect.void;
      for (const [userId, time] of recordedAt) {
        if (at - time < RECORD_EVERY_MS) break;
        recordedAt.delete(userId);
      }
      // Deleted first, so the map stays ordered oldest to newest.
      recordedAt.delete(id);
      recordedAt.set(id, at);
      return repo.recordActivity(id, now).pipe(
        Effect.catchAllCause((cause) => {
          recordedAt.delete(id);
          return Effect.logWarning('[onboarding-mail] activity not recorded', cause);
        })
      );
    });
};
