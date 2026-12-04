// Feature: sleighline-core-game-loop, Property 16: Speed stays bounded and decays above the max
import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { BOOST_DECAY_RATE, BOOST_OVERSHOOT, SLEIGH_MAX_SPEED, SLEIGH_MIN_SPEED } from '../../src/config';
import { createSleighState, update } from '../../src/sleigh';
import { createRunState } from '../../src/state';

const frameArb = fc.record({
  dt: fc.double({ min: 0.001, max: 0.1, noNaN: true }),
  steer: fc.double({ min: -1, max: 1, noNaN: true }),
  action: fc.boolean(),
});

describe('Property 16: Speed stays bounded and decays above the max', () => {
  /**
   * **Validates: Requirements 7.7**
   */
  it('keeps speed within SLEIGH_MIN_SPEED..SLEIGH_MAX_SPEED + BOOST_OVERSHOOT and decays above the max on action-free frames', () => {
    fc.assert(
      fc.property(
        fc.double({ min: SLEIGH_MIN_SPEED, max: SLEIGH_MAX_SPEED + BOOST_OVERSHOOT, noNaN: true }),
        fc.double({ min: 0, max: 0.999, noNaN: true }),
        fc.array(frameArb, { minLength: 1, maxLength: 200 }),
        (startSpeed, startNeedle, frames) => {
          const runState = createRunState();
          runState.phase = 'racing';
          const sleigh = createSleighState({ rotation: { z: 0 } } as never);
          sleigh.speed = startSpeed;
          sleigh.needle = startNeedle;

          for (const { dt, steer, action } of frames) {
            const before = sleigh.speed;
            update(dt, runState, { steer, action }, sleigh);

            expect(sleigh.speed).toBeGreaterThanOrEqual(SLEIGH_MIN_SPEED);
            expect(sleigh.speed).toBeLessThanOrEqual(SLEIGH_MAX_SPEED + BOOST_OVERSHOOT);
            expect(runState.speed).toBe(sleigh.speed);

            if (!action && before > SLEIGH_MAX_SPEED) {
              const expected = Math.max(SLEIGH_MAX_SPEED, before - BOOST_DECAY_RATE * dt);
              expect(sleigh.speed).toBeCloseTo(expected, 9);
              expect(sleigh.speed).toBeLessThanOrEqual(before);
              expect(sleigh.speed).toBeGreaterThanOrEqual(SLEIGH_MAX_SPEED);
            }
          }
        },
      ),
      { numRuns: 200 },
    );
  });
});
