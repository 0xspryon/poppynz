import { PlatformSettingsRepo, platformSettingKeys } from '@repo/db';
import { safetyVerificationConfig } from '@repo/env';
import { Effect } from 'effect';

/** The env default (SAFETY_VERIFICATION_ADMIN_FEE_CENTS), or 500 when the
 * config can't be read — the same fallback the safety-verification policy
 * uses. */
export const defaultCredibledAdminFeeCents = safetyVerificationConfig.pipe(
  Effect.map((config) => config.adminFeeCents),
  Effect.orElseSucceed(() => 500)
);

/** A stored value is used only when it is a non-negative integer; anything
 * else (never set, or a hand-edited row) falls back to the default. */
export const parseAdminFeeCents = (value: unknown): number | null =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : null;

/**
 * The Credibled administration fee in force now (pre-tax cents) and where it
 * came from. Admins change it on the fly (`platform_settings`); payments
 * freeze the fee they were quoted, so a change never rewrites a charge.
 */
export const currentCredibledAdminFee = Effect.gen(function* () {
  const settings = yield* PlatformSettingsRepo;
  const row = yield* settings.get(platformSettingKeys.credibledAdminFeeCents);
  const stored = row ? parseAdminFeeCents(row.value) : null;
  const defaultCents = yield* defaultCredibledAdminFeeCents;
  return stored !== null
    ? {
        adminFeeCents: stored,
        defaultCents,
        source: 'setting' as const,
        updatedAt: row!.updatedAt,
        updatedByUserId: row!.updatedByUserId
      }
    : {
        adminFeeCents: defaultCents,
        defaultCents,
        source: 'default' as const,
        updatedAt: null,
        updatedByUserId: null
      };
});
