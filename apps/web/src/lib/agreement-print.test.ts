import { describe, expect, it } from 'vitest';
import { agreementFilename } from './agreement-print';

const contractId = '01a1a2e9-dbb6-7389-aac5-7e33caaeca1a';

describe('agreementFilename', () => {
	it('names the agreement version first, then the signer, the terms version and the contract', () => {
		expect(
			agreementFilename({
				contractId,
				templateVersion: 2,
				contractVersion: 1,
				side: 'helper',
				signerName: 'Hana Helper'
			})
		).toBe(`service-agreement-v2-helper-hana-helper-terms-v1-${contractId}.md`);
	});

	it('keeps accented and punctuated names readable and file-safe', () => {
		expect(
			agreementFilename({
				contractId,
				templateVersion: 3,
				contractVersion: 2,
				side: 'family',
				signerName: "  Zoé O'Neil-Brûlé / Côté "
			})
		).toBe(`service-agreement-v3-family-zoe-o-neil-brule-cote-terms-v2-${contractId}.md`);
	});

	it('leaves the name out when nothing usable is left of it', () => {
		expect(
			agreementFilename({
				contractId,
				templateVersion: 2,
				contractVersion: 1,
				side: 'family',
				signerName: '李 雷'
			})
		).toBe(`service-agreement-v2-family-terms-v1-${contractId}.md`);
	});
});
