import { readFileSync } from 'node:fs';
import { DBNotFoundError, emptyTcDocumentRepo, makeTcDocumentRepoTest } from '@repo/db';
import type { TcDocument, TcDocumentVersion } from '@repo/db';
import { ConfigProvider, Effect } from 'effect';
import { describe, expect, it } from 'vitest';
import { withLateCancellation25 } from '../../../packages/seeder/src/seeds/0014_terms_late_cancellation_25';
import {
  checkTermsDrift,
  describeFinding,
  extractTermsFigures,
  reportTermsDrift,
  termsDrift,
  TERMS_SLUG,
  type TermsPolicy
} from './terms-drift';

// The Terms as seeded (seed 0009), the text production publishes.
const seededTerms = readFileSync(
  new URL('../../../packages/seeder/src/seeds/content/terms_of_service_v2.md', import.meta.url),
  'utf8'
);

const matching: TermsPolicy = {
  providerCommissionBps: 1500,
  familyCommissionBps: 500,
  cancellationNoticeHours: 24,
  lateCancellationHelperBps: 2000
};

describe('extractTermsFigures', () => {
  it('reads the fees and cancellation rules from the seeded Terms', () => {
    expect(extractTermsFigures(seededTerms)).toEqual({
      helperFeePercent: 15,
      familyFeePercent: 5,
      cancellationNoticeHours: 24,
      lateCancellationChargePercent: 20
    });
  });

  it('reads each figure from its own clause, whatever the others say', () => {
    const terms = [
      '**9.3** Caregiver Service Fee. Poppynz deducts a service fee of 12.5% of the Charges.',
      '**9.4** Family Service Fee. Poppynz charges the Client a service fee equal to 6% of the Charges.',
      '**10.1** Client cancellation at least 48 hours before the start: a full refund.',
      '**10.2** Client cancellation less than 48 hours before: a refund equal to 70% of the Charges.'
    ].join('\n\n');
    expect(extractTermsFigures(terms)).toEqual({
      helperFeePercent: 12.5,
      familyFeePercent: 6,
      cancellationNoticeHours: 48,
      lateCancellationChargePercent: 30
    });
  });

  it('gives null for a clause that is missing or reworded beyond recognition', () => {
    expect(extractTermsFigures('**9.3** Fees are set out in the Fee Schedule.')).toEqual({
      helperFeePercent: null,
      familyFeePercent: null,
      cancellationNoticeHours: null,
      lateCancellationChargePercent: null
    });
  });
});

describe('termsDrift', () => {
  const figures = extractTermsFigures(seededTerms);

  it('finds nothing when every setting matches the Terms', () => {
    expect(termsDrift(figures, matching)).toEqual([]);
  });

  it('names the clause, both figures and the variable for each disagreement', () => {
    const findings = termsDrift(figures, {
      ...matching,
      providerCommissionBps: 1800,
      lateCancellationHelperBps: 2500
    });
    expect(findings.map(describeFinding)).toEqual([
      '9.3 helper service fee: Terms say 15%, CONTRACT_PROVIDER_COMMISSION_BPS gives 18%',
      '10.2 late-cancellation charge: Terms say 20%, CONTRACT_LATE_CANCELLATION_HELPER_BPS gives 25%'
    ]);
  });

  it('reports a clause it could not read rather than passing it', () => {
    const findings = termsDrift({ ...figures, cancellationNoticeHours: null }, matching);
    expect(findings.map(describeFinding)).toEqual([
      '10.1 cancellation notice: not found in the Terms (setting 24 hours, CONTRACT_CANCELLATION_NOTICE_HOURS)'
    ]);
  });
});

describe('checkTermsDrift', () => {
  const run = (repo: Parameters<typeof makeTcDocumentRepoTest>[0], env: Record<string, string>) =>
    Effect.runPromise(
      checkTermsDrift.pipe(
        Effect.provide(makeTcDocumentRepoTest(repo)),
        Effect.withConfigProvider(ConfigProvider.fromMap(new Map(Object.entries(env))))
      )
    );
  const published = (content: string) => ({
    ...emptyTcDocumentRepo,
    findActiveBySlug: (slug: string) =>
      slug === TERMS_SLUG
        ? Effect.succeed({ id: 'terms' } as TcDocument)
        : Effect.fail(new DBNotFoundError({ entity: 'tcDocument', value: slug })),
    findLatestPublished: () => Effect.succeed({ version: 2, content } as TcDocumentVersion)
  });

  it('compares the published Terms with the environment', async () => {
    const result = await run(published(seededTerms), {
      CONTRACT_LATE_CANCELLATION_HELPER_BPS: '2000'
    });
    expect(result).toEqual({ status: 'checked', version: 2, findings: [] });
  });

  it('finds the v2 Terms (20%) at odds with the default setting (25%)', async () => {
    const result = await run(published(seededTerms), {});
    expect(result.status === 'checked' && result.findings.map((finding) => finding.clause)).toEqual(
      ['10.2']
    );
  });

  it('finds nothing at the defaults once seed 0014 has published the 25% clause', async () => {
    const result = await run(published(withLateCancellation25(seededTerms)!), {});
    expect(result).toEqual({ status: 'checked', version: 2, findings: [] });
  });

  it('has nothing to compare before any Terms are published', async () => {
    expect(await run(emptyTcDocumentRepo, {})).toEqual({ status: 'no_terms' });
  });
});

describe('reportTermsDrift', () => {
  const reports: Array<{ message: string; context: unknown }> = [];
  const report = (message: string, context: unknown) => void reports.push({ message, context });

  it('reports one problem carrying every disagreeing clause', () => {
    reports.length = 0;
    const line = reportTermsDrift(
      {
        status: 'checked',
        version: 2,
        findings: termsDrift(extractTermsFigures(seededTerms), {
          ...matching,
          familyCommissionBps: 600,
          cancellationNoticeHours: 48
        })
      },
      report
    );
    expect(reports).toEqual([
      {
        message:
          'The published Terms of Service disagree with the configured fees or cancellation rules',
        context: {
          tags: { check: 'terms-drift' },
          extra: {
            termsVersion: 2,
            findings: [
              '9.4 family service fee: Terms say 5%, CONTRACT_FAMILY_COMMISSION_BPS gives 6%',
              '10.1 cancellation notice: Terms say 24 hours, CONTRACT_CANCELLATION_NOTICE_HOURS gives 48 hours'
            ]
          }
        }
      }
    ]);
    expect(line).toContain('disagree');
  });

  it('reports nothing when they match, or when there are no Terms', () => {
    reports.length = 0;
    expect(reportTermsDrift({ status: 'checked', version: 2, findings: [] }, report)).toBe(
      'terms drift: Terms v2 match the settings'
    );
    expect(reportTermsDrift({ status: 'no_terms' }, report)).toContain('no published Terms');
    expect(reports).toEqual([]);
  });
});
