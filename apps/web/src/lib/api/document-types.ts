/** Admin CRUD for KYC document types (screen 8d), backed by /kyc-docs/types. */
import type { CredibledCheckTypeValue } from '@repo/credibled/check-types';
import { apiClient, call, type ApiResult, type ErrorsOf } from './client';

const listEndpoint = apiClient['kyc-docs'].types.$get;
const createEndpoint = apiClient['kyc-docs'].types.$post;
const updateEndpoint = apiClient['kyc-docs'].types[':id'].$patch;
const removeEndpoint = apiClient['kyc-docs'].types[':id'].$delete;

export type DocumentType = Extract<
	Awaited<ReturnType<typeof listDocumentTypes>>,
	{ ok: true }
>['data'][number];
export type DocumentTypeListError = ErrorsOf<typeof listEndpoint>;
export type DocumentTypeMutationError =
	| ErrorsOf<typeof createEndpoint>
	| ErrorsOf<typeof updateEndpoint>;

export interface DocumentTypeDraft {
	name: string;
	/** Which applicant role owes this document. */
	appliesToRole: 'service-provider' | 'family';
	isOptional: boolean;
	requiresExpiryDate: boolean;
	/** Months the document lasts after its issue date (First Aid: 36): the
	 * applicant then gives the issue date and the expiry is worked out. */
	validityMonths: number | null;
	/** Credibled check type to order, or null for upload-only. */
	credibledCheckTypeValue: CredibledCheckTypeValue | null;
	/** Pre-tax price in cents. Required once a check type is set — Credibled
	 * publishes no pricing, so somebody has to enter it. */
	credibledCostCents: number | null;
	/** This type is the safety gate for its role: uploading it creates the
	 * safety verification rather than an ordinary document. One per role. */
	isSafetyGate: boolean;
	/** Where an optional check is offered: ISO country, or '*' for any country
	 * abroad; null = everywhere. Province narrows it (SOQUIJ: QC). */
	countryCode: string | null;
	provinceCode: string | null;
}

export async function listDocumentTypes() {
	return call(listEndpoint());
}

export async function createDocumentType(draft: DocumentTypeDraft) {
	return call(createEndpoint({ json: draft }));
}

export async function updateDocumentType(id: string, patch: Partial<DocumentTypeDraft>) {
	// The API reads PATCH bodies via parseJsonBody (no hono validator), so the
	// RPC input type omits `json` — the client still serializes it at runtime.
	const args = { param: { id }, json: patch } as unknown as Parameters<typeof updateEndpoint>[0];
	return call(updateEndpoint(args));
}

export async function removeDocumentType(id: string) {
	return call(removeEndpoint({ param: { id } }));
}

export type { ApiResult };

// The Credibled administration fee — admins change it on the fly; payments
// keep the fee they were quoted. Backed by /admin/credibled-settings.
const credibledSettingsEndpoint = apiClient.admin['credibled-settings'].$get;
const updateCredibledSettingsEndpoint = apiClient.admin['credibled-settings'].$put;

export type CredibledSettings = Extract<
	Awaited<ReturnType<typeof getCredibledSettings>>,
	{ ok: true }
>['data'];

export async function getCredibledSettings() {
	return call(credibledSettingsEndpoint());
}

export async function updateCredibledSettings(input: { adminFeeCents: number }) {
	// The API reads this body via parseJsonBody (no hono validator), so the RPC
	// input type omits `json` — the client still serializes it at runtime.
	const args = { json: input } as unknown as Parameters<typeof updateCredibledSettingsEndpoint>[0];
	return call(updateCredibledSettingsEndpoint(args));
}
