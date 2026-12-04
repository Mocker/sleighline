// Feature: sleighline-core-game-loop, Property 4: Touch drag steer is proportional and clamped
import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { touchDragToSteer } from '../../src/input';
import { TOUCH_DRAG_STEER_RATIO } from '../../src/config';

const coord = fc.double({ min: -10000, max: 10000, noNaN: true });

describe('Property 4: Touch drag steer is proportional and clamped', () => {
  /**
   * **Validates: Requirements 3.6**
   */
  it('equals drag offset * ratio, clamped to [-1, 1]', () => {
    fc.assert(
      fc.property(coord, coord, (originX, currentX) => {
        const expected = Math.max(-1, Math.min(1, (currentX - originX) * TOUCH_DRAG_STEER_RATIO));
        const steer = touchDragToSteer(originX, currentX);
        expect(steer).toBeGreaterThanOrEqual(-1);
        expect(steer).toBeLessThanOrEqual(1);
        expect(steer).toBeCloseTo(expected, 10);
      }),
      { numRuns: 200 },
    );
  });

  it('is exactly proportional (unclamped) for small drags', () => {
    const limit = 1 / TOUCH_DRAG_STEER_RATIO;
    fc.assert(
      fc.property(coord, fc.double({ min: -limit, max: limit, noNaN: true }), (originX, delta) => {
        const steer = touchDragToSteer(originX, originX + delta);
        expect(Math.abs(steer - delta * TOUCH_DRAG_STEER_RATIO)).toBeLessThan(1e-6);
      }),
      { numRuns: 200 },
    );
  });
});
