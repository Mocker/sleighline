// Feature: sleighline-core-game-loop, Property 15: Cooldown blocks repeated ACTION effects
import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import {
  BOOST_COOLDOWN,
  BOOST_DECAY_RATE,
  NEEDLE_SWEEP_RATE,
  SLEIGH_ACCELERATION,
  SLEIGH_MAX_SPEED,
  SLEIGH_MIN_SPEED,
  SWEET_SPOT_MAX,
  SWEET_SPOT_MIN,
} from '../../src/config';
import { createSleighState, update } from '../../src/sleigh';
import { createRunState } from '../../src/state';

/** Normal per-frame acceleration / overshoot decay, with no ACTION effect. */
function advancedSpeed(speed: number, dt: number): number {
  if (speed < SLEIGH_MAX_SPEED) return Math.min(speed + SLEIGH_ACCELERATION * dt, SLEIGH_MAX_SPEED);
  if (speed > SLEIGH_MAX_SPEED) return Math.max(speed - BOOST_DECAY_RATE * dt, SLEIGH_MAX_SPEED);
  return speed;
}

describe('Property 15: Cooldown blocks repeated ACTION effects', () => {
  /**
   * **Validates: Requirements 7.6**
   */
  it('ignores ACTION presses until BOOST_COOLDOWN seconds have elapsed since the last event', () => {
    // Needle value after the first frame's sweep, per zone (perfect / overheat / weak).
    const targetNeedle = fc.oneof(
      fc.double({ min: SWEET_SPOT_MIN + 0.01, max: SWEET_SPOT_MAX - 0.01, noNaN: true }),
      fc.double({ min: SWEET_SPOT_MAX + 0.01, max: 0.99, noNaN: true }),
      fc.double({ min: 0.3, max: SWEET_SPOT_MIN - 0.01, noNaN: true }),
    );
    // Further frames whose total stays strictly under BOOST_COOLDOWN.
    const frames = fc
      .array(fc.double({ min: 0.001, max: 0.05, noNaN: true }), { minLength: 1, maxLength: 30 })
      .filter((dts) => dts.reduce((a, b) => a + b, 0) < BOOST_COOLDOWN - 0.01);

    fc.assert(
      fc.property(
        fc.double({ min: SLEIGH_MIN_SPEED, max: SLEIGH_MAX_SPEED, noNaN: true }),
        targetNeedle,
        fc.double({ min: 0.001, max: 0.05, noNaN: true }),
        fc.integer({ min: 0, max: 20 }),
        frames,
        (speed, target, firstDt, coal, dts) => {
          const startNeedle = target - NEEDLE_SWEEP_RATE * firstDt;
          fc.pre(startNeedle >= 0);

          const runState = createRunState();
          runState.phase = 'racing';
          runState.coal = coal;
          const sleigh = createSleighState({ rotation: { z: 0 } } as never);
          sleigh.speed = speed;
          sleigh.needle = startNeedle;

          // First press fires an event and starts the cooldown.
          update(firstDt, runState, { steer: 0, action: true }, sleigh);
          expect(sleigh.cooldown).toBe(BOOST_COOLDOWN);
          expect(sleigh.needle).toBe(0);

          const perfect = runState.perfectCount;
          const weak = runState.weakCount;
          const overheat = runState.overheatCount;
          const coalAfter = runState.coal;
          const lastEvent = runState.lastEvent;

          let expectedSpeed = sleigh.speed;
          let expectedNeedle = 0;
          for (const dt of dts) {
            update(dt, runState, { steer: 0, action: true }, sleigh);

            expectedSpeed = Math.max(SLEIGH_MIN_SPEED, advancedSpeed(expectedSpeed, dt));
            expectedNeedle += NEEDLE_SWEEP_RATE * dt;

            expect(runState.perfectCount).toBe(perfect);
            expect(runState.weakCount).toBe(weak);
            expect(runState.overheatCount).toBe(overheat);
            expect(runState.coal).toBe(coalAfter);
            expect(runState.lastEvent).toBe(lastEvent);
            // Needle keeps sweeping from 0 and is never reset by a blocked press.
            expect(sleigh.needle).toBeCloseTo(expectedNeedle, 9);
            // Speed only follows normal acceleration / decay.
            expect(sleigh.speed).toBeCloseTo(expectedSpeed, 9);
            expect(runState.speed).toBe(sleigh.speed);
            expect(sleigh.cooldown).toBeGreaterThan(0);
          }
        },
      ),
      { numRuns: 200 },
    );
  });
});
