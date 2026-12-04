// Feature: sleighline-core-game-loop, Property 22: Timer formatting is correct for any remaining time
import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { RUN_DURATION } from '../../src/config';
import { formatTime } from '../../src/hud';

function parse(s: string): { minutes: number; seconds: number } {
  const match = /^(\d+):(\d{2})$/.exec(s);
  expect(match).not.toBeNull();
  return { minutes: Number(match![1]), seconds: Number(match![2]) };
}

describe('Property 22: Timer formatting is correct for any remaining time', () => {
  /**
   * **Validates: Requirements 8.2**
   */
  it('formats as m:ss and round-trips to ceil(input) for non-negative times', () => {
    fc.assert(
      fc.property(
        fc.oneof(
          fc.double({ min: 0, max: RUN_DURATION, noNaN: true }),
          fc.double({ min: 0, max: RUN_DURATION * 10, noNaN: true }),
          fc.integer({ min: 0, max: RUN_DURATION }),
        ),
        (t) => {
          const { minutes, seconds } = parse(formatTime(t));
          expect(seconds).toBeGreaterThanOrEqual(0);
          expect(seconds).toBeLessThan(60);
          expect(minutes * 60 + seconds).toBe(Math.ceil(t));
        },
      ),
      { numRuns: 100 },
    );
  });

  it('shows 0:00 for negative and non-finite values', () => {
    fc.assert(
      fc.property(
        fc.oneof(
          fc.double({ max: 0, noNaN: true, noDefaultInfinity: true }),
          fc.constantFrom(NaN, Infinity, -Infinity),
        ),
        (t) => {
          expect(formatTime(t)).toBe('0:00');
        },
      ),
      { numRuns: 100 },
    );
  });
});
