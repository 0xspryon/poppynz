import { afterEach, describe, expect, it } from 'vitest';
import { overwriteGetLocale } from '$lib/paraglide/runtime';
import { adjustmentProblem, announceBalance, entryLabel, onBalanceRead } from './points';

afterEach(() => {
	overwriteGetLocale(() => 'en');
});

describe('adjustmentProblem', () => {
	it('accepts a whole number up to the limit either way, with a reason', () => {
		expect(adjustmentProblem(50, 'Welcome gift')).toBeNull();
		expect(adjustmentProblem(10_000, 'Welcome gift')).toBeNull();
		expect(adjustmentProblem(-10_000, 'Correction')).toBeNull();
	});

	it('names the real limit when the amount is over it', () => {
		overwriteGetLocale(() => 'en');
		expect(adjustmentProblem(10_001, 'Welcome gift')).toBe(
			'One adjustment can add or remove at most 10,000 hugs.'
		);
		expect(adjustmentProblem(-25_000, 'Correction')).toBe(
			'One adjustment can add or remove at most 10,000 hugs.'
		);
		overwriteGetLocale(() => 'fr');
		expect(adjustmentProblem(10_001, 'Cadeau')).toMatch(
			/^Un ajustement peut ajouter ou retirer au plus 10.000 câlins\.$/
		);
	});

	it('keeps the general message for 0, fractions and a missing reason', () => {
		overwriteGetLocale(() => 'en');
		const general = 'Enter an email, a whole number of hugs (not 0) and a reason.';
		expect(adjustmentProblem(0, 'reason')).toBe(general);
		expect(adjustmentProblem(1.5, 'reason')).toBe(general);
		expect(adjustmentProblem(Number.NaN, 'reason')).toBe(general);
		expect(adjustmentProblem(5, ' a ')).toBe(general);
	});
});

describe('entryLabel', () => {
	it('labels hugs taken back and given back, in both languages', () => {
		overwriteGetLocale(() => 'en');
		expect(entryLabel('paid_hours_reversal')).toBe('Paid care changed: hugs taken back');
		expect(entryLabel('paid_hours_restored')).toBe('Paid care confirmed: hugs given back');
		overwriteGetLocale(() => 'fr');
		expect(entryLabel('paid_hours_reversal')).toBe('Soins payés modifiés : câlins repris');
		expect(entryLabel('paid_hours_restored')).toBe('Soins payés confirmés : câlins rendus');
	});
});

describe('balance announcements', () => {
	it('reach every listener until it stops listening', () => {
		const heard: Array<number> = [];
		const stop = onBalanceRead((balance) => heard.push(balance));
		announceBalance(120);
		stop();
		announceBalance(5);
		expect(heard).toEqual([120]);
	});
});
