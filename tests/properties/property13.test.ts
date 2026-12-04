// Feature: sleighline-core-game-loop, Property 13: Weak Boost adds gain and resets the needle
import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import {
  BOOST_COOLDOWN,
  BOOST_DECAY_RATE,
  BOOST_OVERSHOOT,
  NEEDLE_SWEEP_RATE,
  SLEIGH_ACCELERATION,
  SLEIGH_MAX_SPEED,
  SLEIGH_MIN_SPEED,
  SWEET_SPOT_MIN,
  WEAK_BOOST_GAIN,
} from '../../src/config';
import { createSleighState, update } from '../../src/sleigh';
import { createRunState } from '../../src/state';

/** Speed after the pre-action acceleration/decay step of update(). */
function advancedSpeed(speed: number, dt: number): number {
  if (speed < SLEIGH_MAX_SPEED) return Math.min(speed + SLEIGH_ACCELERATION * dt, SLEIGH_MAX_SPEED);
  if (speed > SLEIGH_MAX_SPEED) return Math.max(speed - BOOST_DECAY_RATE * dt, SLEIGH_MAX_SPEED);
  return speed;
}

describe('Property 13: Weak Boost adds gain and resets the needle', () => {
  /**
   * **Validates: Requirements 7.4**
   */
  it('adds WEAK_BOOST_GAIN, resets the needle to 0, and counts a weak boost', () => {
    const scenario = fc
      .record({
        dt: fc.double({ min: 0.001, max: 0.05, noNaN: true }),
        speed: fc.double({ min: SLEIGH_MIN_SPEED, max: SLEIGH_MAX_SPEED + BOOST_OVERSHOOT, noNaN: true }),
        frac: fc.double({ min: 0, max: 1, noNaN: true, noDefaultInfinity: true }),
      })
      .map(({ dt, speed, frac }) => {
        // Start needle chosen so the post-sweep needle stays below SWEET_SPOT_MIN (no wrap).
        const maxStart = SWEET_SPOT_MIN - NEEDLE_SWEEP_RATE * dt - 1e-6;
        return { dt, speed, needle: frac * maxStart };
      });

    fc.assert(
      fc.property(scenario, ({ dt, speed, needle }) => {
        const runState = createRunState();
        runState.phase = 'racing';
        const sleigh = createSleighState({ rotation: { z: 0 } } as never);
        sleigh.speed = speed;
        sleigh.needle = needle;
        sleigh.cooldown = 0;

        // Precondition: needle is in the weak zone when the action is resolved.
        expect((needle + NEEDLE_SWEEP_RATE * dt) % 1).toBeLessThan(SWEET_SPOT_MIN);

        update(dt, runState, { steer: 0, action: true }, sleigh);

        const expected = Math.max(
          SLEIGH_MIN_SPEED,
          Math.min(SLEIGH_MAX_SPEED + BOOST_OVERSHOOT, advancedSpeed(speed, dt) + WEAK_BOOST_GAIN),
        );
        expect(sleigh.speed).toBeCloseTo(expected, 9);
        expect(runState.speed).toBeCloseTo(expected, 9);
        expect(sleigh.needle).toBe(0);
        expect(runState.needle).toBe(0);
        expect(sleigh.cooldown).toBe(BOOST_COOLDOWN);
        expect(runState.weakCount).toBe(1);
        expect(runState.perfectCount).toBe(0);
        expect(runState.overheatCount).toBe(0);
        expect(runState.coal).toBe(0);
      }),
      { numRuns: 200 },
    );
  });
});
