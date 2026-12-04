/**
 * Helper vetting — a helper is approved once two helpers, or a family and a
 * helper, vouch for them, or once an admin met them on an onboarding call.
 * Backed by /helper-vetting.
 */
import { apiClient, call } from './client';

const meEndpoint = apiClient['helper-vetting'].me.$get;
const settingsEndpoint = apiClient['helper-vetting'].settings.$get;
const updateSettingsEndpoint = apiClient['helper-vetting'].settings.$put;
const confirmInterviewEndpoint = apiClient['helper-vetting'][':userId'].interview.$post;
const undoInterviewEndpoint = apiClient['helper-vetting'][':userId'].interview.$delete;

export type MyVetting = Extract<Awaited<ReturnType<typeof getMyVetting>>, { ok: true }>['data'];
export type HelperVetting = NonNullable<MyVetting['vetting']>;
export type HelperVettingSettings = Extract<
	Awaited<ReturnType<typeof getHelperVettingSettings>>,
	{ ok: true }
>['data'];

/** The signed-in helper's own vetting and the booking link. */
export async function getMyVetting() {
	return call(meEndpoint());
}

export async function getHelperVettingSettings() {
	return call(settingsEndpoint());
}

export async function updateHelperVettingSettings(input: { bookingUrl: string | null }) {
	// The API reads these bodies via parseJsonBody (no hono validator), so the
	// RPC input type omits `json` — the client still serializes it at runtime.
	const args = { json: input } as unknown as Parameters<typeof updateSettingsEndpoint>[0];
	return call(updateSettingsEndpoint(args));
}

/** "I met this helper on a video call" — vets them in place of vouches. */
export async function confirmInterview(userId: string, note: string | null) {
	const args = { param: { userId }, json: { note } } as unknown as Parameters<
		typeof confirmInterviewEndpoint
	>[0];
	return call(confirmInterviewEndpoint(args));
}

export async function undoInterview(userId: string) {
	return call(undoInterviewEndpoint({ param: { userId } }));
}
