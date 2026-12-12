/** Poppynz Points, backed by /points (members) and /admin/points (admins). */
import { apiClient, call, type ErrorsOf } from './client';

const summaryEndpoint = apiClient.points.$get;
const redeemEndpoint = apiClient.points.redemptions.$post;
const adminListEndpoint = apiClient.admin.points.redemptions.$get;
const adminMemberEndpoint = apiClient.admin.points.users[':userId'].$get;
const resolveEndpoint = apiClient.admin.points.redemptions[':id'].$post;
const adjustEndpoint = apiClient.admin.points.adjustments.$post;

export type PointsSummary = Extract<Awaited<ReturnType<typeof getPoints>>, { ok: true }>['data'];
export type PointsEntry = PointsSummary['entries'][number];
export type PointsRedemption = PointsSummary['redemptions'][number];
export type PointsReward = PointsSummary['rewards'][number];
export type AdminPointsRedemption = Extract<
	Awaited<ReturnType<typeof listPointsRedemptions>>,
	{ ok: true }
>['data']['redemptions'][number];
export type PointsRedemptionStatus = 'requested' | 'fulfilled' | 'cancelled';

export type PointsError =
	| ErrorsOf<typeof summaryEndpoint>
	| ErrorsOf<typeof redeemEndpoint>
	| ErrorsOf<typeof adminListEndpoint>
	| ErrorsOf<typeof adminMemberEndpoint>
	| ErrorsOf<typeof resolveEndpoint>
	| ErrorsOf<typeof adjustEndpoint>;

export async function getPoints() {
	return call(summaryEndpoint());
}

export async function redeemPoints(reward: string) {
	// The API reads the body via parseJsonBody (no hono validator), so the
	// RPC input type omits `json` — the client still serializes it at runtime.
	const args = { json: { reward } } as unknown as Parameters<typeof redeemEndpoint>[0];
	return call(redeemEndpoint(args));
}

export async function listPointsRedemptions(status: PointsRedemptionStatus) {
	const args = { query: { status } } as unknown as Parameters<typeof adminListEndpoint>[0];
	return call(adminListEndpoint(args));
}

/** One member's balance, history and reward requests (the Users page's details). */
export async function getMemberPoints(userId: string) {
	return call(adminMemberEndpoint({ param: { userId } }));
}

export async function resolvePointsRedemption(
	id: string,
	input: { action: 'fulfil' | 'cancel'; note?: string | null }
) {
	const args = { param: { id }, json: input } as unknown as Parameters<typeof resolveEndpoint>[0];
	return call(resolveEndpoint(args));
}

export async function adjustPoints(input: { email: string; points: number; note: string }) {
	const args = { json: input } as unknown as Parameters<typeof adjustEndpoint>[0];
	return call(adjustEndpoint(args));
}
