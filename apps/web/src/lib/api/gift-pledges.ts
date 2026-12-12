/** Gift pledges: the giver's and recipient's emailed links (/gift-pledges) and
 * the admin list (/admin/gift-pledges). */
import { apiClient, call } from './client';

const confirmEndpoint = apiClient['gift-pledges'].confirm[':token'].$post;
const getEndpoint = apiClient['gift-pledges'][':token'].$get;
const needsEndpoint = apiClient['gift-pledges'][':token'].needs.$post;
const listEndpoint = apiClient.admin['gift-pledges'].$get;
const statusEndpoint = apiClient.admin['gift-pledges'][':id'].status.$post;

export const GIFT_NEEDS = [
	'childcare',
	'respite',
	'housekeeping',
	'meals',
	'elder_care',
	'errands',
	'other'
] as const;
export type GiftNeed = (typeof GIFT_NEEDS)[number];

export type Gift = Extract<Awaited<ReturnType<typeof getGift>>, { ok: true }>['data'];
export type AdminGift = Extract<
	Awaited<ReturnType<typeof listGiftPledges>>,
	{ ok: true }
>['data']['gifts'][number];

export async function confirmGift(token: string) {
	return call(confirmEndpoint({ param: { token } }));
}

export async function getGift(token: string) {
	return call(getEndpoint({ param: { token } }));
}

export async function shareGiftNeeds(
	token: string,
	input: { postalCode: string; needs: Array<GiftNeed>; note: string | null }
) {
	const args = { param: { token }, json: input } as unknown as Parameters<typeof needsEndpoint>[0];
	return call(needsEndpoint(args));
}

export async function listGiftPledges() {
	return call(listEndpoint());
}

export async function setGiftStatus(id: string, status: AdminGift['status']) {
	const args = { param: { id }, json: { status } } as unknown as Parameters<
		typeof statusEndpoint
	>[0];
	return call(statusEndpoint(args));
}
