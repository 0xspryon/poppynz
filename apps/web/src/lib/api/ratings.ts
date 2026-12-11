/** Session ratings (families), backed by /ratings (`rating: create`). */
import { apiClient, call, type ErrorsOf } from './client';

const pendingEndpoint = apiClient.ratings.pending.$get;
const rateEndpoint = apiClient.ratings.$post;

export type PendingRating = Extract<
	Awaited<ReturnType<typeof listPendingRatings>>,
	{ ok: true }
>['data']['pending'][number];

export type RatingError = ErrorsOf<typeof pendingEndpoint> | ErrorsOf<typeof rateEndpoint>;

export const RATING_COMPLIMENTS = [
	'on_time',
	'great_with_kids',
	'caring',
	'tidy',
	'clear_communication',
	'above_and_beyond'
] as const;
export const RATING_REASONS = [
	'late',
	'no_show',
	'not_as_agreed',
	'communication',
	'safety_concern',
	'other'
] as const;
export type RatingCompliment = (typeof RATING_COMPLIMENTS)[number];
export type RatingReason = (typeof RATING_REASONS)[number];

export async function listPendingRatings() {
	return call(pendingEndpoint());
}

export async function rateSession(input: {
	sessionId: string;
	thumbs: 'up' | 'down';
	compliments: ReadonlyArray<RatingCompliment>;
	reason: RatingReason | null;
	note: string | null;
}) {
	// The API reads the body itself; the RPC input type omits `json`.
	const args = { json: input } as unknown as Parameters<typeof rateEndpoint>[0];
	return call(rateEndpoint(args));
}
