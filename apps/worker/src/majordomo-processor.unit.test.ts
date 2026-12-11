import {
  makeApprovalRepoTest,
  makeMajordomoRepoTest,
  makeRatingRepoTest,
  makeSafetyVerificationRepoTest,
  type MajordomoListRow
} from '@repo/db';
import { Effect, Layer } from 'effect';
import { describe, expect, it } from 'vitest';
import { processMajordomoStanding } from './majordomo-processor';

const now = new Date('2026-12-11T12:00:00Z');
const listRow = (userId: string, status: string, pausedReason: string | null = null): MajordomoListRow => ({
  userId,
  status,
  pausedReason,
  appliedAt: now,
  approvedAt: now,
  approvedByUserId: null,
  statusChangedAt: now,
  createdAt: now,
  name: userId,
  email: `${userId}@x.test`
});

describe('processMajordomoStanding', () => {
  it('pauses an inactive Majordomo, resumes a recovered one, leaves applications alone', async () => {
    const changes: Array<string> = [];
    const layer = Layer.mergeAll(
      makeMajordomoRepoTest({
        list: () =>
          Effect.succeed([
            listRow('idle', 'active'),
            listRow('back', 'paused', 'inactive'),
            listRow('fine', 'active'),
            listRow('applicant', 'applied')
          ]),
        facts: (userId) =>
          Effect.succeed({
            signedUpAt: new Date('2026-01-01'),
            paidMinutes: 9000,
            agreementsWithCare: 4,
            hasDocumentCredential: true,
            metOnCall: true,
            recentNoShows: 0,
            lastCareAt: userId === 'idle' ? new Date('2026-08-01') : new Date('2026-12-08'),
            fastTracked: false
          }),
        setStatus: (userId, status, reason) => {
          changes.push(`${userId}:${status}:${reason}`);
          return Effect.succeed(null);
        }
      }),
      makeRatingRepoTest({ recentForHelper: () => Effect.succeed([]) }),
      makeApprovalRepoTest({ findCurrentByUserId: () => Effect.succeed({} as never) }),
      makeSafetyVerificationRepoTest({
        findLive: () => Effect.succeed({ status: 'verified', expiresOn: '2027-06-01', route: 'credibled' } as never)
      } as never)
    );
    const result = await Effect.runPromise(processMajordomoStanding(now).pipe(Effect.provide(layer)));
    expect(result).toEqual({ paused: 1, resumed: 1 });
    expect(changes).toEqual(['idle:paused:inactive', 'back:active:null']);
  });
});
