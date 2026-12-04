// Feature: sleighline-core-game-loop, Property 24: Entering racing resets Run_State regardless of prior values
import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import * as THREE from 'three';
import { RUN_DURATION, SLEIGH_BASE_SPEED } from '../../src/config';
import { createRunState, update, type UpdateDeps } from '../../src/state';
import { createSleighState } from '../../src/sleigh';

const noop = () => {};

describe('Property 24: Entering racing resets Run_State regardless of prior values', () => {
  /**
   * **Validates: Requirements 9.2**
   */
  it('resets distance, counts, coal, needle, speed and timer when the action starts a run from menu', () => {
    fc.assert(
      fc.property(
        fc.double({ min: 0, max: 1e6, noNaN: true }),
        fc.nat({ max: 1000 }),
        fc.nat({ max: 1000 }),
        fc.nat({ max: 1000 }),
        fc.nat({ max: 1000 }),
        fc.double({ min: 0, max: 1, noNaN: true }),
        fc.double({ min: 0, max: 100, noNaN: true }),
        fc.double({ min: -100, max: RUN_DURATION, noNaN: true }),
        fc.double({ min: 0.001, max: 0.1, noNaN: true }),
        (distance, perfect, weak, overheat, coal, needle, speed, timeRemaining, dt) => {
          const rs = createRunState();
          rs.phase = 'menu';
          rs.distanceTraveled = distance;
          rs.perfectCount = perfect;
          rs.weakCount = weak;
          rs.overheatCount = overheat;
          rs.coal = coal;
          rs.needle = needle;
          rs.speed = speed;
          rs.timeRemaining = timeRemaining;

          const deps = {
            sleigh: createSleighState(new THREE.Group()),
            track: {},
            hud: {},
            input: { steer: 0, action: true },
            fns: { sleigh: noop, track: noop, hud: noop },
          } as unknown as UpdateDeps;

          update(dt, rs, deps);

          expect(rs.phase).toBe('racing');
          expect(rs.distanceTraveled).toBe(0);
          expect(rs.perfectCount).toBe(0);
          expect(rs.weakCount).toBe(0);
          expect(rs.overheatCount).toBe(0);
          expect(rs.coal).toBe(0);
          expect(rs.needle).toBe(0);
          expect(rs.speed).toBe(SLEIGH_BASE_SPEED);
          // The transition frame also runs the racing tick: timer = RUN_DURATION - dt.
          expect(rs.timeRemaining).toBeCloseTo(RUN_DURATION - dt, 9);
        },
      ),
      { numRuns: 100 },
    );
  });
});
