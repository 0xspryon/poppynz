import { describe, expect, it } from 'vitest';
import { BLOG, BLOG_POSTS, BLOG_STRINGS, blogBody } from './content/blog.ts';
import { FAMILIES } from './content/families.ts';
import { HELPERS } from './content/helpers.ts';
import { HOME } from './content/home.ts';
import { RESPITE } from './content/respite.ts';
import { LANGS } from './content/types';
import { fillPolicy } from './policy.ts';
import { LANDING_POLICY_DEFAULTS, policyFromEnv } from './policy-env.ts';

const NBSP = ' ';

describe('policyFromEnv', () => {
  it('uses the defaults when nothing is set, and for empty build args', () => {
    expect(policyFromEnv({})).toEqual(LANDING_POLICY_DEFAULTS);
    expect(policyFromEnv({ CONTRACT_FAMILY_COMMISSION_BPS: '', SITE_ORIGIN: ' ' })).toEqual(
      LANDING_POLICY_DEFAULTS
    );
  });

  it('reads the api variables and the site origin', () => {
    expect(
      policyFromEnv({
        CONTRACT_FAMILY_COMMISSION_BPS: '600',
        CONTRACT_PROVIDER_COMMISSION_BPS: '1800',
        CONTRACT_MAJORDOMO_COMMISSION_BPS: '1000',
        CONTRACT_RESPITE_FAMILY_COMMISSION_BPS: '300',
        SITE_ORIGIN: 'https://staging.poppynz.com/'
      })
    ).toEqual({
      familyFeeBps: 600,
      helperFeeBps: 1800,
      majordomoFeeBps: 1000,
      respiteFamilyFeeBps: 300,
      siteOrigin: 'https://staging.poppynz.com'
    });
  });

  it('fails the build on a malformed value', () => {
    expect(() => policyFromEnv({ CONTRACT_FAMILY_COMMISSION_BPS: '5%' })).toThrow(
      /CONTRACT_FAMILY_COMMISSION_BPS/
    );
    expect(() => policyFromEnv({ CONTRACT_PROVIDER_COMMISSION_BPS: '10001' })).toThrow();
    expect(() => policyFromEnv({ SITE_ORIGIN: 'poppynz.com/blog' })).toThrow(/SITE_ORIGIN/);
  });
});

describe('fillPolicy', () => {
  const fill = (text: string, lang: 'en' | 'fr' = 'en', html = false) =>
    fillPolicy(text, lang, { html, policy: LANDING_POLICY_DEFAULTS });

  it('writes the default fees as the copy always had them', () => {
    expect(fill('plus a {{rate:family}} service fee')).toBe('plus a 5% service fee');
    expect(fill('keep {{keeps:helper}}')).toBe('keep 85%');
    expect(fill('{{rate:helper}} / {{rate:majordomo}} / {{rate:respiteFamily}}')).toBe(
      '15% / 12% / 2.5%'
    );
    expect(fill('{{fee:family:8400}} {{with:family:8400}}')).toBe('$4.20 $88.20');
    expect(fill('− {{fee:helper:8400}} = {{less:helper:8400}}')).toBe('− $12.60 = $71.40');
    expect(fill('{{gross:helper:2500}}')).toBe('$29.50');
    expect(fill('{{fee:respiteFamily:8000}} {{fee:respiteFamily:8000:short}}')).toBe('$2.00 $2');
  });

  it('formats French with a no-break space, an entity in HTML', () => {
    expect(fill('{{rate:respiteFamily}} · {{fee:family:8400}}', 'fr')).toBe(
      `2,5${NBSP}% · 4,20${NBSP}$`
    );
    expect(fill('{{rate:helper}}, {{less:helper:8400}}', 'fr', true)).toBe(
      '15&nbsp;%, 71,40&nbsp;$'
    );
  });

  it('follows a changed fee through the percentages and the worked examples', () => {
    const policy = { ...LANDING_POLICY_DEFAULTS, familyFeeBps: 600, helperFeeBps: 2000 };
    const changed = (text: string) => fillPolicy(text, 'en', { policy });
    expect(changed('{{rate:family}} {{fee:family:8400}} {{with:family:8400}}')).toBe(
      '6% $5.04 $89.04'
    );
    expect(changed('{{keeps:helper}} {{less:helper:8400}} {{gross:helper:2500}}')).toBe(
      '80% $67.20 $31.50'
    );
  });

  it('refuses a placeholder it cannot fill', () => {
    expect(() => fill('{{rate:landlord}}')).toThrow(/unknown party/);
    expect(() => fill('{{fee:family}}')).toThrow(/needs an amount/);
  });
});

describe('the copy', () => {
  it('has no unfilled fee placeholder left, in either language', () => {
    const bodies = BLOG_POSTS.flatMap((key) => LANGS.map((lang) => blogBody(key, lang)));
    const all = JSON.stringify([HOME, FAMILIES, HELPERS, RESPITE, BLOG, BLOG_STRINGS, bodies]);
    expect(all).not.toMatch(/\{\{(rate|keeps|fee|with|less|gross)/);
  });

  it('quotes the fees this build was given', () => {
    // The test build has no fee variables set, so these are the defaults.
    expect(FAMILIES.en.fee.example.total).toBe('$88.20');
    expect(HELPERS.en.earnings.example.total).toBe('$71.40');
    expect(RESPITE.fr.price.totalValue).toBe(`82,00${NBSP}$`);
    expect(blogBody('hourly-rate', 'en')).toContain('How the 15% service fee works');
  });
});
