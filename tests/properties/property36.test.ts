// Feature: sleighline-core-game-loop, Property 36: Field of view is a bounded function of speed
import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { fovForSpeed } from '../../src/main';
import { BOOST_OVERSHOOT, CAMERA_FOV_MAX, CAMERA_FOV_MIN, SLEIGH_MAX_SPEED, SLEIGH_MIN_SPEED } from '../../src/config';

const CEILING = SLEIGH_MAX_SPEED + BOOST_OVERSHOOT;
const EPS = 1e-9;
const speed = fc.double({ min: -100, max: 500, noNaN: true });
const inRange = fc.double({ min: 0, max: CEILING, noNaN: true });

describe('Property 36: Field of view is a bounded function of speed', () => {
  /**
   * **Validates: Requirements 11.3**
   */
  it('always stays within [CAMERA_FOV_MIN, CAMERA_FOV_MAX]', () => {
    fc.assert(
      fc.property(speed, (s) => {
        const f = fovForSpeed(s);
        expect(f).toBeGreaterThanOrEqual(CAMERA_FOV_MIN);
        expect(f).toBeLessThanOrEqual(CAMERA_FOV_MAX);
      }),
      { numRuns: 100 },
    );
  });

  /**
   * **Validates: Requirements 11.3**
   */
  it('is monotonically non-decreasing in speed', () => {
    fc.assert(
      fc.property(speed, speed, (a, b) => {
        const [lo, hi] = a <= b ? [a, b] : [b, a];
        expect(fovForSpeed(hi)).toBeGreaterThanOrEqual(fovForSpeed(lo));
      }),
      { numRuns: 100 },
    );
  });

  /**
   * **Validates: Requirements 11.3**
   */
  it('is proportional to speed / (max speed + overshoot)', () => {
    fc.assert(
      fc.property(inRange, (s) => {
        const expected = CAMERA_FOV_MIN + (CAMERA_FOV_MAX - CAMERA_FOV_MIN) * (s / CEILING);
        expect(Math.abs(fovForSpeed(s) - expected)).toBeLessThanOrEqual(EPS);
      }),
      { numRuns: 100 },
    );
  });

  /**
   * **Validates: Requirements 11.3**
   */
  it('equals MIN at zero speed, stays at/near MIN at min speed, and equals MAX at or above top speed', () => {
    expect(fovForSpeed(0)).toBe(CAMERA_FOV_MIN);
    expect(fovForSpeed(SLEIGH_MIN_SPEED)).toBeGreaterThanOrEqual(CAMERA_FOV_MIN);
    expect(fovForSpeed(CEILING)).toBeCloseTo(CAMERA_FOV_MAX, 9);
    fc.assert(
      fc.property(fc.double({ min: CEILING, max: 1e6, noNaN: true }), (s) => {
        expect(fovForSpeed(s)).toBeCloseTo(CAMERA_FOV_MAX, 9);
      }),
      { numRuns: 100 },
    );
  });
});
