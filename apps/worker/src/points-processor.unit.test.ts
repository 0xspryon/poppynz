import { makePointsRepoTest, type AwardPaidHoursInput } from '@repo/db';
import { POINTS_PROGRAM_START } from '@repo/points';
import { Effect } from 'effect';
import { describe, expect, it } from 'vitest';
import { processPointsAward } from './points-processor';

describe('processPointsAward', () => {
  it('awards settled sessions (7 days back), then corrects changed ones, then the bonuses', async () => {
    const calls: Array<{ kind: string; input: AwardPaidHoursInput & Record<string, unknown> }> = [];
    const now = new Date('2026-12-20T03:15:00Z');
    const summary = await Effect.runPromise(
      processPointsAward(now).pipe(
        Effect.provide(
          makePointsRepoTest({
            awardPaidHours: (input) => {
              calls.push({ kind: 'hours', input });
              return Effect.succeed(4);
            },
            correctPaidHours: () => {
              calls.push({ kind: 'corrections', input: {} as never });
              return Effect.succeed(6);
            },
            awardReferralBonuses: (input) => {
              calls.push({ kind: 'referral', input });
              return Effect.succeed(1);
            },
            awardWaitlistSignups: (input) => {
              calls.push({ kind: 'waitlist', input: input as never });
              return Effect.succeed(2);
            },
            awardReferralSignups: (input) => {
              calls.push({ kind: 'signups', input: input as never });
              return Effect.succeed(3);
            },
            awardProfileApprovals: (input) => {
              calls.push({ kind: 'profiles', input: input as never });
              return Effect.succeed(5);
            }
          })
        )
      )
    );
    expect(summary).toEqual({
      paidHours: 4,
      paidHoursCorrections: 6,
      referralBonuses: 1,
      waitlistSignups: 2,
      referralSignups: 3,
      profileApprovals: 5
    });
    expect(calls.map((call) => call.kind)).toEqual([
      'hours',
      'corrections',
      'referral',
      'waitlist',
      'signups',
      'profiles'
    ]);
    expect(calls[0]!.input).toEqual({
      endedBy: new Date('2026-12-13T03:15:00Z'),
      programStart: POINTS_PROGRAM_START,
      pointsPerHour: 10
    });
    expect(calls[2]!.input).toMatchObject({ bonusPoints: 200, qualifyingMinutes: 600 });
    expect(calls[3]!.input).toEqual({ programStart: POINTS_PROGRAM_START, points: 100 });
    expect(calls[4]!.input).toEqual({
      programStart: POINTS_PROGRAM_START,
      points: 75,
      limitPerInviter: 10
    });
    expect(calls[5]!.input).toEqual({
      programStart: POINTS_PROGRAM_START,
      points: 50,
      fastPoints: 50,
      fastDays: 3
    });
  });
});
