/** Paid respite receipts (/billing/receipts/:id) and private visit notes
 * (/contracts/:id/care-notes). */
import { apiClient, call, type ErrorsOf } from './client';

const receiptEndpoint = apiClient.billing.receipts[':id'].$get;
const pdfEndpoint = apiClient.billing.receipts[':id'].pdf.$post;
const formEndpoint = apiClient.billing.receipts[':id']['worker-form'].$post;
const notesEndpoint = apiClient.contracts[':id']['care-notes'].$get;
const saveNotesEndpoint = apiClient.contracts[':id']['care-notes'].$put;

export type CareReceiptData = Extract<
	Awaited<ReturnType<typeof getCareReceipt>>,
	{ ok: true }
>['data'];
export type CareReceipt = Extract<CareReceiptData, { state: 'ready' }>['receipt'];
export type CareReceiptError = ErrorsOf<typeof receiptEndpoint>;
export type CareNotesData = Extract<Awaited<ReturnType<typeof getCareNotes>>, { ok: true }>['data'];
export type CareNotesInput = Pick<
	CareNotesData['notes'],
	'communication' | 'transitions' | 'settling' | 'other'
>;

export async function getCareReceipt(paymentId: string) {
	return call(receiptEndpoint({ param: { id: paymentId } }));
}

/** The receipt as a PDF file. The child's name is sent for this one download
 * and not kept. Null when it could not be made. */
export async function downloadCareReceipt(
	paymentId: string,
	input: { locale: 'en' | 'fr'; childName: string | null }
): Promise<Blob | null> {
	const args = { param: { id: paymentId }, json: input } as unknown as Parameters<
		typeof pdfEndpoint
	>[0];
	try {
		const response = await pdfEndpoint(args);
		return response.ok ? await response.blob() : null;
	} catch {
		return null;
	}
}

export async function requestWorkerForm(paymentId: string, program: string) {
	const args = { param: { id: paymentId }, json: { program } } as unknown as Parameters<
		typeof formEndpoint
	>[0];
	return call(formEndpoint(args));
}

export async function getCareNotes(contractId: string) {
	return call(notesEndpoint({ param: { id: contractId } }));
}

export async function saveCareNotes(contractId: string, input: CareNotesInput) {
	const args = { param: { id: contractId }, json: input } as unknown as Parameters<
		typeof saveNotesEndpoint
	>[0];
	return call(saveNotesEndpoint(args));
}
