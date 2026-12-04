// Feature: sleighline-core-game-loop, Property 3: Pointer steer is proportional and clamped
import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { pointerOffsetToSteer } from '../../src/input';

describe('Property 3: Pointer steer is proportional and clamped', () => {
  /** **Validates: Requirements 3.5** */
  it('equals center offset over half width, clamped to [-1, 1], including pointers outside the canvas', () => {
    fc.assert(
      fc.property(
        fc.double({ min: 1, max: 4000, noNaN: true }), // canvas width
        fc.double({ min: -1000, max: 1000, noNaN: true }), // canvas left
        fc.double({ min: -10000, max: 10000, noNaN: true }), // pointer X (may be outside canvas)
        (width, left, pointerX) => {
          const steer = pointerOffsetToSteer(pointerX, left, width);
          const half = width / 2;
          const expected = Math.max(-1, Math.min(1, (pointerX - (left + half)) / half));
          expect(steer).toBeGreaterThanOrEqual(-1);
          expect(steer).toBeLessThanOrEqual(1);
          expect(steer).toBeCloseTo(expected, 9);
        },
      ),
      { numRuns: 200 },
    );
  });

  it('is proportional (unclamped) for pointers inside the canvas', () => {
    fc.assert(
      fc.property(
        fc.double({ min: 1, max: 4000, noNaN: true }),
        fc.double({ min: -1000, max: 1000, noNaN: true }),
        fc.double({ min: 0, max: 1, noNaN: true }),
        (width, left, frac) => {
          const steer = pointerOffsetToSteer(left + frac * width, left, width);
          expect(steer).toBeCloseTo(2 * frac - 1, 6);
        },
      ),
      { numRuns: 200 },
    );
  });

  it('saturates at the extremes for pointers far outside the canvas', () => {
    expect(pointerOffsetToSteer(-5000, 0, 800)).toBe(-1);
    expect(pointerOffsetToSteer(5000, 0, 800)).toBe(1);
    expect(pointerOffsetToSteer(400, 0, 800)).toBe(0);
  });
});
