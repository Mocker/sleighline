// Feature: sleighline-core-game-loop, Property 21: Displacement is frame-rate independent
import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import * as THREE from 'three';
import { LANE_HALF_WIDTH, SLEIGH_ACCELERATION, SLEIGH_BASE_SPEED, SLEIGH_MAX_SPEED, STEER_SPEED } from '../../src/config';
import { createSleighState, update } from '../../src/sleigh';
import { createRunState } from '../../src/state';

function simulate(steer: number, startSpeed: number, total: number, fps: number) {
  const runState = createRunState();
  runState.phase = 'racing';
  const sleigh = createSleighState(new THREE.Group());
  sleigh.speed = startSpeed;
  const frames = Math.round(total * fps);
  const dt = total / frames;
  for (let i = 0; i < frames; i++) update(dt, runState, { steer, action: false }, sleigh);
  return { lateral: sleigh.position, forward: runState.distanceTraveled };
}

const agree = (a: number, b: number) => Math.abs(a - b) <= 0.01 * Math.max(Math.abs(a), Math.abs(b)) + 1e-9;

describe('Property 21: Displacement is frame-rate independent', () => {
  /**
   * **Validates: Requirements 6.6**
   */
  it('lateral and forward displacement agree within 1% across frame rates', () => {
    fc.assert(
      fc.property(
        // Total time is a multiple of 1/6 s so 30, 60 and 144 fps all give whole frame counts.
        fc.integer({ min: 2, max: 27 }),
        fc.double({ min: -0.95, max: 0.95, noNaN: true }),
        fc.double({ min: SLEIGH_BASE_SPEED, max: 40, noNaN: true }),
        fc.constantFrom(60, 144),
        (sixths, fraction, startSpeed, fastFps) => {
          const total = sixths / 6;
          // Keep lateral travel inside the lane and speed below the cap so no clamp distorts the result.
          expect(startSpeed + SLEIGH_ACCELERATION * total).toBeLessThan(SLEIGH_MAX_SPEED);
          const steer = fraction * Math.min(1, LANE_HALF_WIDTH / (STEER_SPEED * total));
          const slow = simulate(steer, startSpeed, total, 30);
          const fast = simulate(steer, startSpeed, total, fastFps);
          expect(agree(slow.lateral, fast.lateral)).toBe(true);
          expect(agree(slow.forward, fast.forward)).toBe(true);
        },
      ),
      { numRuns: 100 },
    );
  });
});
