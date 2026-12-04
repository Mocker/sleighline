// Feature: sleighline-core-game-loop, Property 19: Lateral displacement and bank are proportional to steer and dt
import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import * as THREE from 'three';
import { SLEIGH_MAX_BANK, STEER_SPEED } from '../../src/config';
import { createSleighState, update } from '../../src/sleigh';
import { createRunState } from '../../src/state';

describe('Property 19: Lateral displacement and bank are proportional to steer and dt', () => {
  /**
   * **Validates: Requirements 6.2, 6.5**
   */
  it('moves by steer*STEER_SPEED*dt and banks by steer*SLEIGH_MAX_BANK', () => {
    fc.assert(
      fc.property(
        fc.double({ min: -1, max: 1, noNaN: true }),
        fc.double({ min: 0.001, max: 0.1, noNaN: true }),
        // Max move is 12 * 0.1 = 1.2, so |start| <= 4 never reaches the clamp at 6.
        fc.double({ min: -4, max: 4, noNaN: true }),
        (steer, dt, start) => {
          const runState = createRunState();
          runState.phase = 'racing';
          const sleigh = createSleighState(new THREE.Group());
          sleigh.position = start;
          update(dt, runState, { steer, action: false }, sleigh);
          expect(sleigh.position - start).toBeCloseTo(steer * STEER_SPEED * dt, 9);
          expect(sleigh.bank).toBeCloseTo(steer * SLEIGH_MAX_BANK, 9);
          expect(sleigh.group.rotation.z).toBeCloseTo(steer * SLEIGH_MAX_BANK, 9);
        },
      ),
      { numRuns: 100 },
    );
  });
});
