import { makeOnboardingMailRepoTest, OnboardingMailRepo } from '@repo/db';
import { Effect } from 'effect';
import { describe, expect, it } from 'vitest';
import { makeRecordApplicantActivity } from './onboarding-activity';

const start = new Date('2026-12-08T12:00:00.000Z');
const later = (minutes: number) => new Date(start.getTime() + minutes * 60_000);

const setup = async (fail = false) => {
  const recorded: Array<string> = [];
  const repo = await Effect.runPromise(
    OnboardingMailRepo.pipe(
      Effect.provide(
        makeOnboardingMailRepoTest({
          recordActivity: (userId) =>
            Effect.suspend(() => {
              recorded.push(userId);
              return fail ? Effect.die('database is down') : Effect.void;
            })
        })
      )
    )
  );
  const record = makeRecordApplicantActivity(repo);
  const visit = (id: string, role: string, at = start, impersonatedBy: string | null = null) =>
    Effect.runPromise(record({ user: { id, role }, session: { impersonatedBy } }, at));
  return { recorded, visit };
};

describe('recording applicant activity', () => {
  it('records families and helpers, at most every 15 minutes each', async () => {
    const { recorded, visit } = await setup();
    await visit('a', 'family');
    await visit('b', 'service-provider', later(1));
    await visit('a', 'family', later(14));
    expect(recorded).toEqual(['a', 'b']);
    await visit('a', 'family', later(15));
    expect(recorded).toEqual(['a', 'b', 'a']);
  });

  it('ignores an admin impersonating them, and other roles', async () => {
    const { recorded, visit } = await setup();
    await visit('a', 'family', start, 'admin-1');
    await visit('admin-1', 'admin');
    expect(recorded).toEqual([]);
    // The impersonation did not use up their own next visit either.
    await visit('a', 'family', later(1));
    expect(recorded).toEqual(['a']);
  });

  it('never fails the request, and tries again on the next one', async () => {
    const { recorded, visit } = await setup(true);
    await visit('a', 'family');
    await visit('a', 'family', later(1));
    expect(recorded).toEqual(['a', 'a']);
  });
});
