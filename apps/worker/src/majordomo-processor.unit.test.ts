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

const idleFacts = {
  signedUpAt: new Date('2026-01-01'),
  paidMinutes: 9000,
  agreementsWithCare: 4,
  hasDocumentCredential: true,
  metOnCall: true,
  recentNoShows: 0,
  lastCareAt: new Date('2026-08-01'),
  fastTracked: false
};
const others = Layer.mergeAll(
  makeRatingRepoTest({ recentForHelper: () => Effect.succeed([]) }),
  makeApprovalRepoTest({ findCurrentByUserId: () => Effect.succeed({} as never) }),
  makeSafetyVerificationRepoTest({
    findLive: () =>
      Effect.succeed({ status: 'verified', expiresOn: '2027-06-01', route: 'credibled' } as never)
  } as never)
);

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
        setStatus: (userId, status, reason, from) => {
          changes.push(`${userId}:${status}:${reason}:from ${from?.join('|')}`);
          return Effect.succeed(listRow(userId, status, reason));
        }
      }),
      others
    );
    const result = await Effect.runPromise(processMajordomoStanding(now).pipe(Effect.provide(layer)));
    expect(result).toEqual({ paused: 1, resumed: 1, failed: 0 });
    // Each write is conditional on the status the sweep read.
    expect(changes).toEqual(['idle:paused:inactive:from active', 'back:active:null:from paused']);
  });

  it('reports a helper whose review fails and still reviews the rest', async () => {
    const reported: Array<string> = [];
    const changes: Array<string> = [];
    const layer = Layer.mergeAll(
      makeMajordomoRepoTest({
        list: () =>
          Effect.succeed([
            listRow('broken', 'active'),
            listRow('dies', 'active'),
            listRow('idle', 'active')
          ]),
        facts: (userId) =>
          userId === 'broken'
            ? Effect.fail(new Error('connection lost') as never)
            : userId === 'dies'
              ? Effect.die('unexpected')
              : Effect.succeed(idleFacts),
        setStatus: (userId, status, reason) => {
          changes.push(`${userId}:${status}`);
          return Effect.succeed(listRow(userId, status, reason));
        }
      }),
      others
    );
    const result = await Effect.runPromise(
      processMajordomoStanding(now, (_cause, userId) => reported.push(userId)).pipe(
        Effect.provide(layer)
      )
    );
    expect(result).toEqual({ paused: 1, resumed: 0, failed: 2 });
    expect(reported).toEqual(['broken', 'dies']);
    expect(changes).toEqual(['idle:paused']);
  });

  it('does not count a change an admin got to first (revoked during the sweep)', async () => {
    const layer = Layer.mergeAll(
      makeMajordomoRepoTest({
        list: () => Effect.succeed([listRow('idle', 'active')]),
        facts: () => Effect.succeed(idleFacts),
        setStatus: () => Effect.succeed(null)
      }),
      others
    );
    const result = await Effect.runPromise(processMajordomoStanding(now).pipe(Effect.provide(layer)));
    expect(result).toEqual({ paused: 0, resumed: 0, failed: 0 });
  });
});
