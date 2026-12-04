// Feature: sleighline-audio-assets, Property 2: fadeToward stays in range and never returns NaN
import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { fadeToward } from '../../src/music';

const anyNumber = fc.double({ noNaN: false, noDefaultInfinity: false });

describe('Property 2: fadeToward stays in range and never returns NaN', () => {
  /**
   * **Validates: Requirements 4.1, 4.2**
   */
  it('returns a finite value in [0, 1] for any input', () => {
    fc.assert(
      fc.property(anyNumber, anyNumber, anyNumber, (current, target, dt) => {
        const out = fadeToward(current, target, dt);
        expect(Number.isFinite(out)).toBe(true);
        expect(out).toBeGreaterThanOrEqual(0);
        expect(out).toBeLessThanOrEqual(1);
      }),
      { numRuns: 200 },
    );
  });

  it('returns the clamped current value when dt is not a finite positive number', () => {
    fc.assert(
      fc.property(
        anyNumber,
        anyNumber,
        fc.oneof(fc.constant(NaN), fc.constant(Infinity), fc.constant(-Infinity), fc.double({ max: 0, noNaN: true })),
        (current, target, dt) => {
          const clamped = Number.isFinite(current) ? Math.min(1, Math.max(0, current)) : 0;
          expect(fadeToward(current, target, dt)).toBe(clamped);
        },
      ),
      { numRuns: 100 },
    );
  });
});
