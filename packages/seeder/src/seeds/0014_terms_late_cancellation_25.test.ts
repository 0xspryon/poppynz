import { describe, expect, it } from 'bun:test';
import { termsV2Content } from './0009_terms_of_service_v2';
import {
  LATE_CANCELLATION_CLAUSE,
  withLateCancellation25
} from './0014_terms_late_cancellation_25';

describe('0014 terms late cancellation 25%', () => {
  it('rewrites clause 10.2 of the seeded Terms and nothing else', async () => {
    const before = await termsV2Content();
    const after = withLateCancellation25(before)!;
    expect(after).toContain(LATE_CANCELLATION_CLAUSE);
    const changed = after.split('\n').filter((line, index) => line !== before.split('\n')[index]);
    expect(changed).toEqual([LATE_CANCELLATION_CLAUSE]);
    expect(after.split('\n').length).toBe(before.split('\n').length);
  });

  it('leaves Terms alone once changed, or when an admin reworded the clause', async () => {
    const once = withLateCancellation25(await termsV2Content())!;
    expect(withLateCancellation25(once)).toBeNull();
    expect(withLateCancellation25('**10.2** Late cancellations are charged in full.')).toBeNull();
  });
});
