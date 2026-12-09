import {
  ApplicantInterviewRepo,
  VouchRepo,
  type ApplicantInterview,
  type VouchWithVoucher
} from '@repo/db';
import { Effect } from 'effect';
import { summariseVouches } from './vouches';

/**
 * Who vets a helper before approval — the "someone must vouch for you" rule.
 * A helper is vetted by ANY of:
 *
 *   - two approved helpers vouching for them,
 *   - one approved family and one approved helper vouching for them, or
 *   - an admin confirming they met them on a video call (the onboarding
 *     interview), which stands in for the vouches.
 *
 * Families are not vetted this way. Only vouches that count right now are
 * used (`vouchCounts`), so a voucher who loses their standing stops counting.
 */

export type VouchCounts = { countingFamilies: number; countingHelpers: number };

export const vouchRuleMet = ({ countingFamilies, countingHelpers }: VouchCounts) =>
  countingHelpers >= 2 || (countingHelpers >= 1 && countingFamilies >= 1);

export type HelperVetting = {
  vouchedByFamilies: number;
  vouchedByHelpers: number;
  metOnCall: boolean;
  metOnCallAt: string | null;
  /** Whether the helper is vetted, and how (the interview wins a tie). */
  satisfied: boolean;
  via: 'interview' | 'vouches' | null;
};

export const helperVetting = (
  counts: VouchCounts,
  interview: Pick<ApplicantInterview, 'createdAt'> | null
): HelperVetting => {
  const byVouches = vouchRuleMet(counts);
  const metOnCall = interview !== null;
  return {
    vouchedByFamilies: counts.countingFamilies,
    vouchedByHelpers: counts.countingHelpers,
    metOnCall,
    metOnCallAt: interview?.createdAt.toISOString() ?? null,
    satisfied: metOnCall || byVouches,
    via: metOnCall ? 'interview' : byVouches ? 'vouches' : null
  };
};

/** Vetting from vouch rows and the live interview, read at `now`. */
export const helperVettingFrom = (
  vouches: Array<VouchWithVoucher>,
  interview: Pick<ApplicantInterview, 'createdAt'> | null,
  now: Date
) => helperVetting(summariseVouches(vouches, now), interview);

/** The vetting of many helpers, in two queries. */
export const loadHelperVetting = (helperUserIds: ReadonlyArray<string>) =>
  Effect.gen(function* () {
    if (helperUserIds.length === 0) return new Map<string, HelperVetting>();
    const [vouches, interviews] = yield* Effect.all(
      [
        VouchRepo.pipe(Effect.flatMap((repo) => repo.listForApplicants([...helperUserIds]))),
        ApplicantInterviewRepo.pipe(
          Effect.flatMap((repo) => repo.listLiveForApplicants(helperUserIds))
        )
      ],
      { concurrency: 'unbounded' }
    );
    const now = new Date();
    return new Map(
      helperUserIds.map((userId) => [
        userId,
        helperVettingFrom(
          vouches.filter((vouch) => vouch.applicantUserId === userId),
          interviews.find((interview) => interview.applicantUserId === userId) ?? null,
          now
        )
      ])
    );
  });

export const loadOneHelperVetting = (helperUserId: string) =>
  loadHelperVetting([helperUserId]).pipe(Effect.map((byUser) => byUser.get(helperUserId)!));
