// Feature: sleighline-core-game-loop, Property 14: Overheat subtracts speed, floored, and adds coal
import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import {
  BOOST_COOLDOWN,
  BOOST_DECAY_RATE,
  BOOST_OVERSHOOT,
  NEEDLE_SWEEP_RATE,
  OVERHEAT_COAL_PENALTY,
  OVERHEAT_SPEED_LOSS,
  SLEIGH_ACCELERATION,
  SLEIGH_MAX_SPEED,
  SLEIGH_MIN_SPEED,
  SWEET_SPOT_MAX,
} from '../../src/config';
import { createSleighState, update } from '../../src/sleigh';
import { createRunState } from '../../src/state';

/** Speed after the frame's acceleration/decay step, before the action resolves. */
function advancedSpeed(speed: number, dt: number): number {
  if (speed < SLEIGH_MAX_SPEED) return Math.min(speed + SLEIGH_ACCELERATION * dt, SLEIGH_MAX_SPEED);
  if (speed > SLEIGH_MAX_SPEED) return Math.max(speed - BOOST_DECAY_RATE * dt, SLEIGH_MAX_SPEED);
  return speed;
}

describe('Property 14: Overheat subtracts speed, floored, and adds coal', () => {
  /**
   * **Validates: Requirements 7.5**
   */
  it('applies overheat penalties when ACTION fires with the needle above the sweet spot', () => {
    fc.assert(
      fc.property(
        fc.double({ min: SLEIGH_MIN_SPEED, max: SLEIGH_MAX_SPEED + BOOST_OVERSHOOT, noNaN: true }),
        fc.double({ min: SWEET_SPOT_MAX + 0.01, max: 0.99, noNaN: true }), // needle after this frame's sweep
        fc.double({ min: 0.001, max: 0.05, noNaN: true }),
        fc.integer({ min: 0, max: 20 }),
        fc.integer({ min: 0, max: 20 }),
        (speed, targetNeedle, dt, coal, overheatCount) => {
          // update() sweeps the needle before resolving ACTION, so back-solve the start value.
          const startNeedle = targetNeedle - NEEDLE_SWEEP_RATE * dt;
          fc.pre(startNeedle >= 0);
          fc.pre((startNeedle + NEEDLE_SWEEP_RATE * dt) % 1 > SWEET_SPOT_MAX);

          const runState = createRunState();
          runState.phase = 'racing';
          runState.coal = coal;
          runState.overheatCount = overheatCount;
          const sleigh = createSleighState({ rotation: { z: 0 } } as never);
          sleigh.speed = speed;
          sleigh.needle = startNeedle;
          sleigh.cooldown = 0;

          update(dt, runState, { steer: 0, action: true }, sleigh);

          const expected = Math.max(SLEIGH_MIN_SPEED, advancedSpeed(speed, dt) - OVERHEAT_SPEED_LOSS);
          expect(sleigh.speed).toBeCloseTo(expected, 9);
          expect(sleigh.speed).toBeGreaterThanOrEqual(SLEIGH_MIN_SPEED);
          expect(runState.speed).toBe(sleigh.speed);
          expect(runState.coal).toBe(coal + OVERHEAT_COAL_PENALTY);
          expect(runState.overheatCount).toBe(overheatCount + 1);
          expect(runState.lastEvent).toBe('overheat');
          expect(sleigh.needle).toBe(0);
          expect(runState.needle).toBe(0);
          expect(sleigh.cooldown).toBe(BOOST_COOLDOWN);
        },
      ),
      { numRuns: 200 },
    );
  });

  /**
   * **Validates: Requirements 7.5**
   */
  it('floors speed at SLEIGH_MIN_SPEED when the loss would drop below it', () => {
    const runState = createRunState();
    runState.phase = 'racing';
    const sleigh = createSleighState({ rotation: { z: 0 } } as never);
    sleigh.speed = SLEIGH_MIN_SPEED;
    sleigh.needle = 0.95 - NEEDLE_SWEEP_RATE * 0.01;

    update(0.01, runState, { steer: 0, action: true }, sleigh);

    expect(sleigh.speed).toBe(SLEIGH_MIN_SPEED);
    expect(runState.coal).toBe(OVERHEAT_COAL_PENALTY);
  });
});
