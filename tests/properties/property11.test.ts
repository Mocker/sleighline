// Feature: sleighline-core-game-loop, Property 11: Needle classification exactly partitions 0 to 1
import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { SWEET_SPOT_MAX, SWEET_SPOT_MIN } from '../../src/config';
import { classifyNeedle } from '../../src/sleigh';

/** Independent oracle: the zones whose Config-defined range contains the needle. */
function matchingZones(needle: number): string[] {
  const zones: string[] = [];
  if (needle < SWEET_SPOT_MIN) zones.push('weak');
  if (needle >= SWEET_SPOT_MIN && needle <= SWEET_SPOT_MAX) zones.push('perfect');
  if (needle > SWEET_SPOT_MAX) zones.push('overheat');
  return zones;
}

describe('Property 11: Needle classification exactly partitions 0 to 1', () => {
  /**
   * **Validates: Requirements 7.8**
   */
  it('classifies every needle in [0, 1] into exactly one zone matching the Config thresholds', () => {
    fc.assert(
      fc.property(fc.double({ min: 0, max: 1, noNaN: true }), (needle) => {
        const zones = matchingZones(needle);
        expect(zones).toHaveLength(1);
        expect(classifyNeedle(needle)).toBe(zones[0]);
      }),
      { numRuns: 200 },
    );
  });

  /**
   * **Validates: Requirements 7.8**
   */
  it('treats SWEET_SPOT_MIN and SWEET_SPOT_MAX as perfect and classifies just outside as weak/overheat', () => {
    expect(classifyNeedle(SWEET_SPOT_MIN)).toBe('perfect');
    expect(classifyNeedle(SWEET_SPOT_MAX)).toBe('perfect');
    expect(classifyNeedle(Math.max(0, SWEET_SPOT_MIN - Number.EPSILON))).toBe(
      SWEET_SPOT_MIN > 0 ? 'weak' : 'perfect',
    );
    expect(classifyNeedle(SWEET_SPOT_MIN - 1e-9)).toBe('weak');
    expect(classifyNeedle(SWEET_SPOT_MAX + 1e-9)).toBe('overheat');
    expect(classifyNeedle(0)).toBe('weak');
    expect(classifyNeedle(1)).toBe('overheat');
  });

  /**
   * **Validates: Requirements 7.8**
   */
  it('classifies needles sampled around the thresholds consistently', () => {
    const near = (t: number) =>
      fc.double({ min: -1e-6, max: 1e-6, noNaN: true }).map((d) => Math.min(1, Math.max(0, t + d)));
    fc.assert(
      fc.property(fc.oneof(near(SWEET_SPOT_MIN), near(SWEET_SPOT_MAX)), (needle) => {
        const zones = matchingZones(needle);
        expect(zones).toHaveLength(1);
        expect(classifyNeedle(needle)).toBe(zones[0]);
      }),
      { numRuns: 200 },
    );
  });
});
