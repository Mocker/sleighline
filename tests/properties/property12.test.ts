// Feature: sleighline-core-game-loop, Property 12: Perfect Boost adds gain and resets the needle
import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { update, createSleighState } from '../../src/sleigh';
import { createRunState } from '../../src/state';
import {
  PERFECT_BOOST_GAIN,
  SLEIGH_MAX_SPEED,
  BOOST_OVERSHOOT,
  SLEIGH_MIN_SPEED,
  SWEET_SPOT_MIN,
  SWEET_SPOT_MAX,
} from '../../src/config';

/**
 * **Validates: Requirements 7.3**
 *
 * update() advances speed and needle before resolving ACTION. With dt = 0 the
 * advance is a no-op, so the needle and speed the action sees are exactly the
 * generated ones.
 */
describe('Property 12: Perfect Boost adds gain and resets the needle', () => {
  it('adds PERFECT_BOOST_GAIN, resets needle to 0, and reports perfect', () => {
    fc.assert(
      fc.property(
        // Speeds where speed + gain stays inside the clamp range.
        fc.double({
          min: SLEIGH_MIN_SPEED,
          max: SLEIGH_MAX_SPEED + BOOST_OVERSHOOT - PERFECT_BOOST_GAIN,
          noNaN: true,
        }),
        fc.double({ min: SWEET_SPOT_MIN, max: SWEET_SPOT_MAX, noNaN: true }),
        (speed, needle) => {
          const sleigh = createSleighState({ rotation: { z: 0 } } as any);
          sleigh.speed = speed;
          sleigh.needle = needle;
          sleigh.cooldown = 0;
          const run = createRunState();
          run.phase = 'racing';

          update(0, run, { steer: 0, action: true }, sleigh);

          expect(sleigh.speed).toBeCloseTo(speed + PERFECT_BOOST_GAIN, 9);
          expect(run.speed).toBeCloseTo(speed + PERFECT_BOOST_GAIN, 9);
          expect(sleigh.needle).toBe(0);
          expect(run.needle).toBe(0);
          expect(run.perfectCount).toBe(1);
          expect(run.lastEvent).toBe('perfect');
        },
      ),
      { numRuns: 100 },
    );
  });
});
