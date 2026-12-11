// @vitest-environment jsdom
import { flushSync, mount, unmount } from 'svelte';
import { describe, expect, it } from 'vitest';
import ReferralOrVouch from './ReferralOrVouch.svelte';

describe('ReferralOrVouch', () => {
	it('explains both and links to the other page', () => {
		const app = mount(ReferralOrVouch, {
			target: document.body,
			props: {
				current: 'referrals',
				referralsHref: '/family/referrals',
				vouchesHref: '/family/vouches'
			}
		});
		flushSync();
		const text = document.body.textContent?.replace(/\s+/g, ' ') ?? '';
		expect(text).toContain('An invite says nothing about the person');
		expect(text).toContain('the helper never sees them');
		const links = [...document.querySelectorAll('a')].map((a) => a.getAttribute('href'));
		expect(links).toEqual(['/family/vouches']);
		unmount(app);
		document.body.innerHTML = '';
	});
});
