import { afterEach, describe, expect, it, vi } from 'vitest';

const { replaceState } = vi.hoisted(() => ({ replaceState: vi.fn() }));
vi.mock('$app/navigation', () => ({ replaceState }));

import { replaceUrlWhenReady } from './replace-url';

afterEach(() => {
	vi.useRealTimers();
	replaceState.mockClear();
});

describe('replaceUrlWhenReady', () => {
	it('waits for the next task before touching the router', () => {
		vi.useFakeTimers();

		replaceUrlWhenReady('/auth/check-email');
		expect(replaceState).not.toHaveBeenCalled();

		vi.runAllTimers();
		expect(replaceState).toHaveBeenCalledWith('/auth/check-email', {});
	});
});
