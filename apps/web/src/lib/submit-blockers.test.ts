import { describe, expect, it } from 'vitest';
import { submitBlockerRows } from './submit-blockers';

const missingId = { kind: 'document_missing', name: 'Government ID' } as const;

describe('submitBlockerRows', () => {
	it('links each helper blocker to the page that fixes it', () => {
		const rows = submitBlockerRows('service-provider', [
			{ kind: 'photo_missing' },
			missingId,
			{ kind: 'document_rejected', name: 'Police check' },
			{ kind: 'document_expired', name: 'First aid' },
			{ kind: 'vetting_incomplete' }
		]);
		expect(rows.map((row) => [row.text, row.action?.label, row.action?.href])).toEqual([
			['Add a profile photo', 'Add photo', '/service-provider/profile'],
			['Government ID hasn’t been uploaded yet', 'Upload', '/service-provider/verification'],
			[
				'Police check was declined — upload a new one',
				'Upload again',
				'/service-provider/verification'
			],
			[
				'First aid has expired — upload a current one',
				'Upload again',
				'/service-provider/verification'
			],
			[
				'Get vouched for, or meet our team on a short video call',
				'Ask for vouches',
				'/service-provider/verification#vouches'
			]
		]);
	});

	it('sends families to their own pages', () => {
		const rows = submitBlockerRows('family', [{ kind: 'photo_missing' }, missingId]);
		expect(rows.map((row) => row.action?.href)).toEqual([
			'/family/profile',
			'/family/verification'
		]);
	});

	it('offers no action where there is nothing to do but wait', () => {
		const [unreviewed] = submitBlockerRows('family', [
			{ kind: 'document_unreviewed', name: 'Government ID' }
		]);
		const [vetting] = submitBlockerRows('family', [{ kind: 'vetting_incomplete' }]);
		expect(unreviewed.text).toBe('Government ID is waiting for our review');
		expect(unreviewed.action).toBeUndefined();
		expect(vetting.action).toBeUndefined();
	});

	it('keeps rows apart when the same kind appears twice', () => {
		const rows = submitBlockerRows('family', [
			missingId,
			{ ...missingId, name: 'Proof of address' }
		]);
		expect(new Set(rows.map((row) => row.key)).size).toBe(2);
	});
});
