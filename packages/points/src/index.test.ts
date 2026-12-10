import { describe, expect, it } from 'bun:test';
import { findReward, pointsForMinutes, rewardsFor } from './index';

describe('pointsForMinutes', () => {
  it('gives 10 points an hour, rounded down', () => {
    expect(pointsForMinutes(60)).toBe(10);
    expect(pointsForMinutes(90)).toBe(15);
    expect(pointsForMinutes(5)).toBe(0);
    expect(pointsForMinutes(6)).toBe(1);
    expect(pointsForMinutes(0)).toBe(0);
    expect(pointsForMinutes(-30)).toBe(0);
  });
});

describe('rewards', () => {
  it('offers families care hours and helpers a check fee credit', () => {
    expect(rewardsFor('family').map((reward) => reward.key)).toEqual(['care-hour']);
    expect(rewardsFor('service-provider').map((reward) => reward.key)).toEqual([
      'check-fee-credit'
    ]);
  });

  it('only finds a reward the role may request', () => {
    expect(findReward('care-hour', 'family')?.points).toBe(500);
    expect(findReward('care-hour', 'service-provider')).toBeNull();
    expect(findReward('nope', 'family')).toBeNull();
  });
});
