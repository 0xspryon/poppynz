import { PlatformSettingsRepo, platformSettingKeys } from '@repo/db';
import { Effect } from 'effect';

/**
 * The page helpers book their onboarding video call on (a Calendly, Google
 * Calendar or Microsoft Bookings link). Admins set it on the fly in
 * `platform_settings`; with none set, helpers are told the team will be in
 * touch instead of being shown a button.
 */

/** Long enough for any booking-page link; a typo guard, not a rule. */
export const MAX_BOOKING_URL_LENGTH = 500;

/** A stored value is used only when it is an https URL; a cleared setting
 * is stored as an empty string. */
export const parseBookingUrl = (value: unknown): string | null => {
  if (typeof value !== 'string' || value.length === 0 || value.length > MAX_BOOKING_URL_LENGTH) {
    return null;
  }
  try {
    return new URL(value).protocol === 'https:' ? value : null;
  } catch {
    return null;
  }
};

export const currentOnboardingCallBookingUrl = Effect.gen(function* () {
  const settings = yield* PlatformSettingsRepo;
  const row = yield* settings.get(platformSettingKeys.onboardingCallBookingUrl);
  return {
    bookingUrl: row ? parseBookingUrl(row.value) : null,
    updatedAt: row?.updatedAt ?? null
  };
});
