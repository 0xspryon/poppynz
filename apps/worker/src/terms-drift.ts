/**
 * Terms drift: the figures the published Terms of Service promise, checked
 * against what this environment is set to charge.
 *
 * The fees and the cancellation rules are settings (packages/env), but the
 * Terms are a versioned document people accept, so they are never rewritten
 * from a setting: a changed fee needs a new Terms version, with notice. What
 * can be automated is noticing that the two disagree. The worker runs this
 * at boot and once a day and reports a disagreement to error tracking as one
 * warning issue (`reportProblem`), so a setting changed without the Terms,
 * or Terms edited without the setting, shows up in Rustrak instead of in a
 * dispute. It reports; it never changes either side.
 *
 * It reads the Terms as published in this environment's database (admins can
 * edit them), not the seeded file.
 */
import { DBNotFoundError, TcDocumentRepo } from '@repo/db';
import { contractBillingConfig, sessionResolutionConfig } from '@repo/env';
import { Effect } from 'effect';

/** The slug of the Terms of Service (packages/seeder, seed 0009). */
export const TERMS_SLUG = 'terms_of_service';

/** What the Terms say, or null where the clause's wording wasn't recognised. */
export type TermsFigures = {
  /** 9.3: the fee deducted from the helper's payout, in percent. */
  helperFeePercent: number | null;
  /** 9.4: the fee added to what the family pays, in percent. */
  familyFeePercent: number | null;
  /** 10.1: a cancellation at least this many hours ahead is refunded in full. */
  cancellationNoticeHours: number | null;
  /** 10.2: the share of a late-cancelled booking that is not refunded. */
  lateCancellationChargePercent: number | null;
};

/** The settings those clauses describe. */
export type TermsPolicy = {
  providerCommissionBps: number;
  familyCommissionBps: number;
  cancellationNoticeHours: number;
  lateCancellationHelperBps: number;
};

/** The text of clause `number` ("9.3"), up to the next numbered clause or heading. */
const clause = (content: string, number: string) => {
  const escaped = number.replace('.', '\\.');
  const match = new RegExp(
    `(?:^|\\n)\\s*\\**${escaped}\\**[\\s.:][\\s\\S]*?(?=\\n\\s*\\**\\d+\\.\\d+\\**[\\s.:]|\\n#|$)`
  ).exec(content);
  return match ? match[0] : null;
};

const numberIn = (text: string | null, pattern: RegExp) => {
  const match = text ? pattern.exec(text) : null;
  return match?.[1] === undefined ? null : Number(match[1].replace(',', '.'));
};

const PERCENT = '(\\d+(?:[.,]\\d+)?)\\s*%';

export const extractTermsFigures = (content: string): TermsFigures => {
  const refund = numberIn(clause(content, '10.2'), new RegExp(`refund[^.]*?${PERCENT}`, 'i'));
  return {
    helperFeePercent: numberIn(
      clause(content, '9.3'),
      new RegExp(`service fee[^.]*?${PERCENT}`, 'i')
    ),
    familyFeePercent: numberIn(
      clause(content, '9.4'),
      new RegExp(`service fee[^.]*?${PERCENT}`, 'i')
    ),
    cancellationNoticeHours: numberIn(clause(content, '10.1'), /at least\s+(\d+)\s+hours/i),
    lateCancellationChargePercent: refund === null ? null : 100 - refund
  };
};

export type TermsDriftFinding = {
  clause: string;
  what: string;
  /** What the Terms say; null when the clause couldn't be read. */
  terms: number | null;
  /** What the environment is set to. */
  setting: number;
  unit: '%' | 'hours';
  variable: string;
};

/** Every clause whose figure differs from the setting, or couldn't be read. */
export const termsDrift = (
  figures: TermsFigures,
  policy: TermsPolicy
): Array<TermsDriftFinding> => {
  const rows: Array<TermsDriftFinding> = [
    {
      clause: '9.3',
      what: 'helper service fee',
      terms: figures.helperFeePercent,
      setting: policy.providerCommissionBps / 100,
      unit: '%',
      variable: 'CONTRACT_PROVIDER_COMMISSION_BPS'
    },
    {
      clause: '9.4',
      what: 'family service fee',
      terms: figures.familyFeePercent,
      setting: policy.familyCommissionBps / 100,
      unit: '%',
      variable: 'CONTRACT_FAMILY_COMMISSION_BPS'
    },
    {
      clause: '10.1',
      what: 'cancellation notice',
      terms: figures.cancellationNoticeHours,
      setting: policy.cancellationNoticeHours,
      unit: 'hours',
      variable: 'CONTRACT_CANCELLATION_NOTICE_HOURS'
    },
    {
      clause: '10.2',
      what: 'late-cancellation charge',
      terms: figures.lateCancellationChargePercent,
      setting: policy.lateCancellationHelperBps / 100,
      unit: '%',
      variable: 'CONTRACT_LATE_CANCELLATION_HELPER_BPS'
    }
  ];
  return rows.filter((row) => row.terms !== row.setting);
};

const shown = (value: number, unit: TermsDriftFinding['unit']) =>
  unit === '%' ? `${value}%` : `${value} ${unit}`;

export const describeFinding = (finding: TermsDriftFinding) =>
  finding.terms === null
    ? `${finding.clause} ${finding.what}: not found in the Terms (setting ${shown(finding.setting, finding.unit)}, ${finding.variable})`
    : `${finding.clause} ${finding.what}: Terms say ${shown(finding.terms, finding.unit)}, ${finding.variable} gives ${shown(finding.setting, finding.unit)}`;

export type TermsDriftResult =
  | { status: 'no_terms' }
  | { status: 'checked'; version: number; findings: Array<TermsDriftFinding> };

/** Compares the published Terms with this environment's settings. */
export const checkTermsDrift = Effect.gen(function* () {
  const repo = yield* TcDocumentRepo;
  const published = yield* repo.findActiveBySlug(TERMS_SLUG).pipe(
    Effect.flatMap((document) => repo.findLatestPublished(document.id)),
    // No Terms published yet (a fresh database): nothing to compare.
    Effect.catchIf(
      (error): error is DBNotFoundError => error instanceof DBNotFoundError,
      () => Effect.succeed(null)
    )
  );
  if (published === null) return { status: 'no_terms' } satisfies TermsDriftResult;
  const billing = yield* contractBillingConfig;
  const resolution = yield* sessionResolutionConfig;
  const findings = termsDrift(extractTermsFigures(published.content), {
    providerCommissionBps: billing.providerCommissionBps,
    familyCommissionBps: billing.familyCommissionBps,
    cancellationNoticeHours: resolution.cancellationNoticeHours,
    lateCancellationHelperBps: resolution.lateCancellationHelperBps
  });
  return { status: 'checked', version: published.version, findings } satisfies TermsDriftResult;
});

/**
 * Runs the check and reports what it finds. One issue however many clauses
 * disagree (the clauses are in its details), so it stays a single line in
 * Rustrak that counts up daily until someone settles it.
 */
export const reportTermsDrift = (
  result: TermsDriftResult,
  report: (
    message: string,
    context: { tags: { check: string }; extra: Record<string, unknown> }
  ) => void
): string => {
  if (result.status === 'no_terms') return 'terms drift: no published Terms to compare';
  if (result.findings.length === 0) {
    return `terms drift: Terms v${result.version} match the settings`;
  }
  const lines = result.findings.map(describeFinding);
  report('The published Terms of Service disagree with the configured fees or cancellation rules', {
    tags: { check: 'terms-drift' },
    extra: { termsVersion: result.version, findings: lines }
  });
  return `terms drift: Terms v${result.version} disagree with the settings: ${lines.join('; ')}`;
};
