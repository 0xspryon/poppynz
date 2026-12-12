import {
  ProviderSearchIndex,
  type ProviderSearchDocument,
  buildProviderSearchDocument,
  getProviderSearchMinRadiusKm
} from '@repo/typesense';
import {
  DBNotFoundError,
  offerFloorCents,
  ProviderSearchRepo,
  RespiteRepo,
  SafetyVerificationRepo,
  UserProfileRepo
} from '@repo/db';
import { hasVerifiedVulnerableSectorCheck, toDateOnly } from '@/api/lib/safety-verification';
import { activeMajordomosAmong, loadPublicStanding } from '@/api/lib/majordomo';
import { Cause, Effect, Exit, Option } from 'effect';
import type { HonoContext, HonoEnv } from '@/api/app-env';
import {
  approvalGateUnavailableResponseBody,
  approvalRequiredResponseBody,
  requireLiveApproval
} from '@/api/lib/approval-gate';
import {
  requireVerifiedSafety,
  safetyVerificationGateUnavailableResponseBody,
  safetyVerificationRequiredResponseBody
} from '@/api/lib/safety-verification-gate';
import {
  authErrorToResponse,
  authenticate,
  handleNever,
  requirePermissions
} from '@/api/lib/effect-auth';
import { loadOneHelperVetting, type HelperVetting } from '@/api/lib/helper-vetting';
import { presignProfileImageUrl } from '@/api/lib/profile-image';
import { scheduleProviderSearchReconcile } from '@/api/lib/provider-search-jobs';
import {
  ProviderSearchRequestValidationError,
  validateProviderSearchQuery
} from './providers.validator';

const publicProvider = (
  provider: {
    userId: string;
    displayName: string | null;
    shortBio: string | null;
    city: string;
    stateProvince: string;
    country: string | null;
    services: Array<string>;
    serviceDescriptions: Array<string>;
    minHourlyRateCents: number;
    maxHourlyRateCents: number;
    currencies: Array<string>;
    distanceKm?: number;
  },
  imageUrl: string | null
) => ({
  userId: provider.userId,
  displayName: provider.displayName,
  shortBio: provider.shortBio,
  image: imageUrl,
  location: {
    city: provider.city,
    stateProvince: provider.stateProvince,
    country: provider.country
  },
  services: provider.services,
  serviceDescriptions: provider.serviceDescriptions,
  minHourlyRateCents: provider.minHourlyRateCents,
  maxHourlyRateCents: provider.maxHourlyRateCents,
  currencies: provider.currencies,
  distanceKm: provider.distanceKm
});

const publicProviderDetail = (
  candidate: Parameters<typeof buildProviderSearchDocument>[0],
  imageUrl: string | null
) => {
  const document = buildProviderSearchDocument(candidate);
  if (!document) return null;

  return {
    userId: document.userId,
    displayName: document.displayName,
    shortBio: document.shortBio,
    image: imageUrl,
    location: {
      city: document.city,
      stateProvince: document.stateProvince,
      country: document.country
    },
    services: candidate.services
      .filter((service) => service.deletedAt === null)
      .map((service) => ({
        id: service.id,
        name: service.name,
        description: service.description,
        hourlyRateCents: service.hourlyRateCents,
        // The lowest offer a family may make (UAT #39): the base rate.
        floorRateCents: offerFloorCents(service),
        currency: service.currency,
        serviceType: service.serviceType ?? ('standard' as const)
      }))
  };
};

export const searchProvidersRouteProgram = (
  headers: Headers,
  query: Record<string, string | undefined>
) =>
  Effect.gen(function* () {
    const input = yield* validateProviderSearchQuery(query);
    const authenticated = yield* authenticate(headers);
    const userAndSession = yield* requirePermissions(headers, { providerSearch: ['read'] })(
      authenticated
    );
    // Mirrors family search: a family browses helpers only once an admin has
    // approved them, on top of their own safety verification.
    yield* requireLiveApproval(userAndSession);
    yield* requireVerifiedSafety(userAndSession);
    const minRadiusKm = yield* getProviderSearchMinRadiusKm.pipe(Effect.orElseSucceed(() => 10));

    let center: [number, number] | undefined;
    if (input.radiusKm !== undefined) {
      if (input.radiusKm < minRadiusKm) {
        return yield* Effect.fail(
          new ProviderSearchRequestValidationError({
            message: `radiusKm must be at least ${minRadiusKm}.`
          })
        );
      }

      const profileRepo = yield* UserProfileRepo;
      const profile = yield* profileRepo.findByUserId(userAndSession.user.id);
      if (typeof profile.latitude !== 'number' || typeof profile.longitude !== 'number') {
        return yield* Effect.fail(
          new ProviderSearchRequestValidationError({
            message: 'A saved location is required for radius search.'
          })
        );
      }
      center = [profile.latitude, profile.longitude];
    }

    const index = yield* ProviderSearchIndex;
    const repo = yield* ProviderSearchRepo;

    // Typesense only nominates ranked candidates; the DB is the authority on
    // eligibility (role, ban, live approval, active services) and on the data
    // we return. Over-fetch candidates and keep scanning until the requested
    // page is full, so stale index entries can't leave holes in a page.
    const needed = input.page * input.perPage;
    const candidatePerPage = Math.min(250, input.perPage * 2);
    const maxCandidatePages = Math.ceil(needed / candidatePerPage) + 2;

    const verified: Array<ProviderSearchDocument & { distanceKm?: number }> = [];
    const staleUserIds: Array<string> = [];
    // Find a replacement leaves the helper who cancelled out of the results.
    let excludedHits = 0;
    let indexTotal = 0;
    let exhausted = false;

    for (
      let candidatePage = 1;
      verified.length < needed && candidatePage <= maxCandidatePages;
      candidatePage += 1
    ) {
      const result = yield* index.searchProviders({
        q: input.q,
        city: input.city,
        service: input.service,
        radiusKm: input.radiusKm,
        center,
        minHourlyRateCents: input.minHourlyRateCents,
        maxHourlyRateCents: input.maxHourlyRateCents,
        page: candidatePage,
        perPage: candidatePerPage,
        sort: input.sort
      });
      indexTotal = result.pagination.total;

      if (result.providers.length === 0) {
        exhausted = true;
        break;
      }

      const candidates = yield* repo.listCandidatesByUserIds(
        result.providers.map((hit) => hit.userId)
      );
      const candidateByUserId = new Map(
        candidates.map((candidate) => [candidate.profile.userId, candidate])
      );

      for (const hit of result.providers) {
        if (input.excludeUserId !== undefined && hit.userId === input.excludeUserId) {
          excludedHits += 1;
          continue;
        }
        const candidate = candidateByUserId.get(hit.userId);
        const document = candidate ? buildProviderSearchDocument(candidate) : null;
        if (document) verified.push({ ...document, distanceKm: hit.distanceKm });
        else staleUserIds.push(hit.userId);
      }

      if (candidatePage * candidatePerPage >= indexTotal) {
        exhausted = true;
        break;
      }
    }

    // Candidates the DB rejected are stale index entries; a reconcile removes them.
    yield* Effect.forEach(staleUserIds, scheduleProviderSearchReconcile, { discard: true });

    const pageStart = (input.page - 1) * input.perPage;
    const pageOfProviders = verified.slice(pageStart, pageStart + input.perPage);
    const total = exhausted
      ? verified.length
      : Math.max(indexTotal - staleUserIds.length - excludedHits, verified.length);

    const providers = yield* Effect.forEach(
      pageOfProviders,
      (provider) =>
        presignProfileImageUrl(provider.image).pipe(
          // A photo link that can't be signed (storage/env trouble) must not
          // take the whole search down — show initials instead (UAT #26).
          Effect.catchTag('ProfileImageUrlError', (error) =>
            Effect.logWarning('search: profile photo could not be signed', error.cause).pipe(
              Effect.as(null)
            )
          ),
          Effect.map((imageUrl) => publicProvider(provider, imageUrl))
        ),
      { concurrency: 5 }
    );
    // The Majordomo badge on each card is a nicety: if it can't be read,
    // the results still show, just without it.
    const majordomoIds = yield* activeMajordomosAmong(
      pageOfProviders.map((provider) => provider.userId)
    ).pipe(Effect.catchAll(() => Effect.succeed(new Set<string>())));
    const providersWithBadges = providers.map((provider) => ({
      ...provider,
      majordomo: majordomoIds.has(provider.userId)
    }));

    // City facet options for the filter dropdown, respecting the other active
    // filters (q/service/rate/radius) but not city itself.
    // The filter dropdown is a nicety: a facet failure leaves it empty
    // rather than failing the results the family asked for.
    const cityFacets = yield* index.listCityFacets({
      q: input.q,
      service: input.service,
      radiusKm: input.radiusKm,
      center,
      minHourlyRateCents: input.minHourlyRateCents,
      maxHourlyRateCents: input.maxHourlyRateCents,
      page: 1,
      perPage: input.perPage,
      sort: input.sort
    }).pipe(
      Effect.catchAll((error) =>
        Effect.logWarning('search: city facets unavailable', error.cause).pipe(
          Effect.as([] as Array<{ value: string; count: number }>)
        )
      )
    );

    return {
      providers: providersWithBadges,
      pagination: { page: input.page, perPage: input.perPage, total },
      facets: { city: cityFacets }
    };
  });

export const getProviderRouteProgram = (headers: Headers, userId: string) =>
  Effect.gen(function* () {
    const authenticated = yield* authenticate(headers);
    const userAndSession = yield* requirePermissions(headers, { providerSearch: ['read'] })(
      authenticated
    );
    yield* requireLiveApproval(userAndSession);
    yield* requireVerifiedSafety(userAndSession);
    const repo = yield* ProviderSearchRepo;
    const candidate = yield* repo.findCandidateByUserId(userId);
    const imageUrl = yield* presignProfileImageUrl(candidate.profile.image);
    const provider = publicProviderDetail(candidate, imageUrl);

    if (!provider)
      return yield* Effect.fail(new DBNotFoundError({ entity: 'provider', value: userId }));
    const vetting = yield* loadOneHelperVetting(userId);
    const verdict = yield* SafetyVerificationRepo.pipe(
      Effect.flatMap((verdicts) => verdicts.findLive(userId, 'service-provider'))
    );
    const standing = yield* loadPublicStanding(userId);
    // Exactly what Poppynz verified for respite care, apart from what the
    // helper says about themselves (the service's own description).
    const respiteClaims = provider.services.some((row) => row.serviceType === 'respite')
      ? yield* Effect.serviceOption(RespiteRepo).pipe(
          Effect.flatMap((repo) =>
            Option.isNone(repo) ? Effect.succeed([]) : repo.value.listCredentials([userId])
          )
        )
      : [];
    return {
      ...provider,
      vetting: familyFacingVetting(
        vetting,
        hasVerifiedVulnerableSectorCheck(verdict, toDateOnly(new Date()))
      ),
      ...standing,
      respiteVerifiedClaims: respiteClaims.map((row) => row.claim)
    };
  });

export { hasVerifiedVulnerableSectorCheck };

/**
 * What a family is told about how a helper was vetted. Every listed helper
 * is approved, which already requires a current safety verification; on top
 * of that, whether Poppynz met them on a call and how many members vouch for
 * them. Never who vouched or what they answered.
 */
export const familyFacingVetting = (vetting: HelperVetting, vulnerableSectorCheck = false) => ({
  safetyVerified: true as const,
  vulnerableSectorCheck,
  interviewedByPoppynz: vetting.metOnCall,
  vouchCount: vetting.vouchedByFamilies + vetting.vouchedByHelpers
});

type ProvidersRouteError =
  | Effect.Effect.Error<ReturnType<typeof searchProvidersRouteProgram>>
  | Effect.Effect.Error<ReturnType<typeof getProviderRouteProgram>>;

const errorToResponse = (c: HonoContext<HonoEnv>, error: ProvidersRouteError) => {
  switch (error._tag) {
    case 'UnauthorizedError':
    case 'ForbiddenError':
    case 'AuthProviderError':
    case 'AuthEntityLookupError':
      return authErrorToResponse(c, error);
    case 'SafetyVerificationRequiredError':
      return c.json({ error: safetyVerificationRequiredResponseBody }, 403);
    case 'SafetyVerificationGateUnavailableError':
      return c.json({ error: safetyVerificationGateUnavailableResponseBody }, 503);
    case 'ApprovalRequiredError':
      return c.json({ error: approvalRequiredResponseBody(error.role) }, 403);
    case 'ApprovalGateUnavailableError':
      return c.json({ error: approvalGateUnavailableResponseBody }, 503);
    case 'ProviderSearchRequestValidationError':
      return c.json(
        { error: { code: 'INVALID_PROVIDER_SEARCH' as const, message: error.message } },
        400
      );
    case 'ProviderSearchIndexError':
      return c.json(
        {
          error: { code: 'PROVIDER_SEARCH_FAILED' as const, message: 'Unable to search providers.' }
        },
        // 503, not 502: ours, retryable, and distinguishable in logs from a
        // reverse-proxy 502 (see docs/staging-search.md).
        503
      );
    case 'ProfileImageUrlError':
      return c.json(
        {
          error: {
            code: 'PROVIDER_IMAGE_URL_FAILED' as const,
            message: 'Unable to create a profile image link.'
          }
        },
        502
      );
    case 'DBNotFoundError':
      return c.json(
        { error: { code: 'PROVIDER_NOT_FOUND' as const, message: 'Provider was not found.' } },
        404
      );
    case 'SqlError':
      return c.json(
        {
          error: {
            code: 'PROVIDER_SEARCH_PROFILE_LOOKUP_FAILED' as const,
            message: 'Unable to load search profile.'
          }
        },
        500
      );
    default:
      return handleNever(c, error);
  }
};

const exitToResponse = <T>(c: HonoContext<HonoEnv>, exit: Exit.Exit<T, ProvidersRouteError>) =>
  Exit.match(exit, {
    onSuccess: (value) => c.json(value),
    onFailure: (cause) => {
      const failure = Cause.failureOption(cause);
      if (Option.isSome(failure)) return errorToResponse(c, failure.value);
      return c.json(
        { error: { code: 'INTERNAL_SERVER_ERROR' as const, message: 'Unexpected server error.' } },
        500
      );
    }
  });

export async function searchProvidersHandler(c: HonoContext<HonoEnv>) {
  const runtime = c.get('runtime');
  const exit = await runtime.runPromiseExit(
    searchProvidersRouteProgram(c.req.raw.headers, {
      q: c.req.query('q'),
      city: c.req.query('city'),
      service: c.req.query('service'),
      excludeUserId: c.req.query('excludeUserId'),
      radiusKm: c.req.query('radiusKm'),
      minHourlyRateCents: c.req.query('minHourlyRateCents'),
      maxHourlyRateCents: c.req.query('maxHourlyRateCents'),
      sort: c.req.query('sort'),
      page: c.req.query('page'),
      perPage: c.req.query('perPage'),
      lat: c.req.query('lat'),
      lng: c.req.query('lng')
    })
  );
  return exitToResponse(c, exit);
}

export async function getProviderHandler(c: HonoContext<HonoEnv>) {
  const runtime = c.get('runtime');
  const exit = await runtime.runPromiseExit(
    getProviderRouteProgram(c.req.raw.headers, c.req.param('userId') ?? '')
  );
  return exitToResponse(c, exit);
}
