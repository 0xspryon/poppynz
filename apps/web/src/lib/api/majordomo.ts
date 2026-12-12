/** Majordomo: a helper's progress (/majordomo) and the admin list (/admin/majordomo). */
import { apiClient, call, type ErrorsOf } from './client';

const mineEndpoint = apiClient.majordomo.$get;
const fastTrackEndpoint = apiClient.majordomo['fast-track'].$post;
const adminEndpoint = apiClient.admin.majordomo.$get;
const approveEndpoint = apiClient.admin.majordomo[':userId'].approve.$post;
const revokeEndpoint = apiClient.admin.majordomo[':userId'].revoke.$post;

export type MyMajordomo = Extract<Awaited<ReturnType<typeof getMyMajordomo>>, { ok: true }>['data'];
export type AdminMajordomo = Extract<
	Awaited<ReturnType<typeof listAdminMajordomo>>,
	{ ok: true }
>['data'];
export type MajordomoCheckKey = MyMajordomo['progress']['checks'][number]['key'];

export type MajordomoError =
	| ErrorsOf<typeof mineEndpoint>
	| ErrorsOf<typeof fastTrackEndpoint>
	| ErrorsOf<typeof adminEndpoint>
	| ErrorsOf<typeof approveEndpoint>
	| ErrorsOf<typeof revokeEndpoint>;

export async function getMyMajordomo() {
	return call(mineEndpoint());
}

export async function fastTrackMajordomo() {
	return call(fastTrackEndpoint());
}

export async function listAdminMajordomo() {
	return call(adminEndpoint());
}

export async function approveMajordomo(userId: string) {
	return call(approveEndpoint({ param: { userId } }));
}

export async function revokeMajordomo(userId: string) {
	return call(revokeEndpoint({ param: { userId } }));
}

const applyEndpoint = apiClient.majordomo.apply.$post;
const declineEndpoint = apiClient.admin.majordomo[':userId'].decline.$post;

export async function applyMajordomo() {
	return call(applyEndpoint());
}

const thumbsDownEndpoint = apiClient.admin.majordomo[':userId']['thumbs-down'].$get;

export type HelperThumbsDown = Extract<
	Awaited<ReturnType<typeof listHelperThumbsDown>>,
	{ ok: true }
>['data']['thumbsDown'][number];

/** Admins: a helper's thumbs down with the reasons (never shown to the helper). */
export async function listHelperThumbsDown(userId: string) {
	return call(thumbsDownEndpoint({ param: { userId } }));
}

export async function declineMajordomo(userId: string) {
	return call(declineEndpoint({ param: { userId } }));
}
