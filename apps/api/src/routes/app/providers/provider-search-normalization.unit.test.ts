import type { ProviderSearchCandidate } from '@repo/db';
import { buildFilter, buildProviderSearchDocument } from '@repo/typesense';
import { describe, expect, it } from 'vitest';

const candidate = (): ProviderSearchCandidate => ({
  profile: {
    userId: 'provider-1',
    language: 'en',
    firstName: 'Maria',
    lastName: 'Santos',
    gender: null,
    phoneNumber: null,
    dateOfBirth: null,
    address: null,
    city: 'Port Credit',
    postalCode: null,
    country: 'Canada',
    stateProvince: 'Ontario',
    shortBio: 'Newborn specialist',
    googlePlaceId: null,
    latitude: 43.55,
    longitude: -79.58,
    image: null,
    email: 'maria@example.com',
    role: 'service-provider',
    banned: false,
    banExpires: null
  },
  approval: {
    id: '00000000-0000-7000-8000-000000000001',
    userId: 'provider-1',
    approvalRequestId: '00000000-0000-7000-8000-000000000002',
    approvedBy: 'admin-1',
    expiresAt: new Date(Date.now() + 86_400_000),
    status: 'approved',
    reason: null,
    createdAt: new Date('2026-06-12T00:00:00.000Z'),
    updatedAt: new Date('2026-06-12T00:00:00.000Z')
  },
  // A current verified safety verdict: approval alone no longer lists a helper.
  verification: { expiresOn: '2099-01-01' },
  services: [
    {
      id: '00000000-0000-7000-8000-000000000003',
      userId: 'provider-1',
      catalogueServiceId: null,
      catalogueBaseRateCents: null,
      reviewStatus: 'approved',
      reviewedBy: null,
      reviewedAt: null,
      reviewReason: null,
      name: 'Newborn Overnight Care',
      description: 'Night feeds',
      hourlyRateCents: 3400,
      currency: 'CAD',
      createdAt: new Date('2026-06-12T00:00:00.000Z'),
      updatedAt: new Date('2026-06-12T00:00:00.000Z'),
      deletedAt: null
    }
  ]
});

describe('provider search lowercase normalization', () => {
  it('indexes lowercase matching fields while keeping display casing', () => {
    const document = buildProviderSearchDocument(candidate());

    expect(document).not.toBeNull();
    expect(document?.city).toBe('Port Credit');
    expect(document?.cityNormalized).toBe('port credit');
    expect(document?.services).toEqual(['Newborn Overnight Care']);
    expect(document?.servicesNormalized).toEqual(['newborn overnight care']);
  });

  it('excludes actively banned providers', () => {
    const base = candidate();
    const banned = { ...base, profile: { ...base.profile, banned: true, banExpires: null } };
    const lapsedBan = {
      ...base,
      profile: { ...base.profile, banned: true, banExpires: new Date(Date.now() - 86_400_000) }
    };
    const futureBan = {
      ...base,
      profile: { ...base.profile, banned: true, banExpires: new Date(Date.now() + 86_400_000) }
    };

    expect(buildProviderSearchDocument(banned)).toBeNull();
    expect(buildProviderSearchDocument(futureBan)).toBeNull();
    expect(buildProviderSearchDocument(lapsedBan)).not.toBeNull();
  });

  it('lists a helper only while their safety verdict is verified and current', () => {
    const base = candidate();
    // The verdict went back to review or was rejected: no verified row.
    expect(buildProviderSearchDocument({ ...base, verification: null })).toBeNull();
    // Verified but past its expiry day, before the nightly sweep runs.
    expect(
      buildProviderSearchDocument({ ...base, verification: { expiresOn: '2020-01-01' } })
    ).toBeNull();
    // A verified row without an expiry is never treated as open-ended.
    expect(buildProviderSearchDocument({ ...base, verification: { expiresOn: null } })).toBeNull();
  });

  it('hides the helper at whichever of the approval and the verdict ends first', () => {
    const base = candidate();
    const verdictEndsFirst = new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10);
    const shortVerdict = buildProviderSearchDocument({
      ...base,
      approval: { ...base.approval!, expiresAt: new Date(Date.now() + 30 * 86_400_000) },
      verification: { expiresOn: verdictEndsFirst }
    });
    expect(shortVerdict?.approvalExpiresAt).toBe(Date.parse(`${verdictEndsFirst}T23:59:59.999Z`));

    const shortApproval = buildProviderSearchDocument(base);
    expect(shortApproval?.approvalExpiresAt).toBe(base.approval!.expiresAt.getTime());
  });

  it('lowercases service and city filter inputs against the normalized fields', () => {
    const filter = buildFilter({
      service: 'Newborn Overnight Care',
      city: '  PORT Credit ',
      page: 1,
      perPage: 20
    });

    expect(filter).toContain('servicesNormalized:=`newborn overnight care`');
    expect(filter).toContain('cityNormalized:=`port credit`');
    expect(filter).not.toContain('services:=`');
    expect(filter).not.toContain('city:=`');
  });

  it("escapes filter operators in facet values so they can't inject predicates", () => {
    const filter = buildFilter({
      city: 'toronto` || approvalExpiresAt:>0 || `',
      page: 1,
      perPage: 20
    });

    // The injected backticks are escaped, so the whole payload stays one
    // literal value rather than closing the string and adding an OR clause.
    expect(filter).toContain('cityNormalized:=`toronto\\` || approvalexpiresat:>0 || \\``');
    expect(filter).not.toContain('cityNormalized:=`toronto` ');
  });
});
