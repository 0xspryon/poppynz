/** The admin onboarding page, backed by /admin/onboarding (`onboarding: list | contact`). */
import { apiClient, call, type ErrorsOf } from './client';

const listEndpoint = apiClient.admin.onboarding.$get;
const outreachEndpoint = apiClient.admin.onboarding[':userId'].outreach.$get;
const reminderEndpoint = apiClient.admin.onboarding[':userId'].reminders.$post;
const contactEndpoint = apiClient.admin.onboarding[':userId'].contacts.$post;

export type AdminOnboardingData = Extract<
	Awaited<ReturnType<typeof listAdminOnboarding>>,
	{ ok: true }
>['data'];
export type OnboardingApplicant = AdminOnboardingData['applicants'][number];
export type LeadTimes = AdminOnboardingData['leadTimes']['family']['allTime'];
export type OutreachEntry = Extract<
	Awaited<ReturnType<typeof listOnboardingOutreach>>,
	{ ok: true }
>['data']['outreach'][number];
export type ContactMethod = 'phone' | 'text' | 'email' | 'other';

export type AdminOnboardingError =
	| ErrorsOf<typeof listEndpoint>
	| ErrorsOf<typeof outreachEndpoint>
	| ErrorsOf<typeof reminderEndpoint>
	| ErrorsOf<typeof contactEndpoint>;

export async function listAdminOnboarding() {
	return call(listEndpoint());
}

export async function listOnboardingOutreach(userId: string) {
	return call(outreachEndpoint({ param: { userId } }));
}

export async function sendOnboardingReminder(userId: string) {
	return call(reminderEndpoint({ param: { userId } }));
}

export async function logOnboardingContact(
	userId: string,
	input: { method: ContactMethod; note: string | null }
) {
	// The API reads the body itself (no hono validator), so the RPC input type
	// omits `json`; the client still sends it.
	const args = { param: { userId }, json: input } as unknown as Parameters<
		typeof contactEndpoint
	>[0];
	return call(contactEndpoint(args));
}
