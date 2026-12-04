// Feature: sleighline-core-game-loop, Property 20: Lateral position stays in range and holds at the limit
import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import * as THREE from 'three';
import { LANE_HALF_WIDTH } from '../../src/config';
import { createSleighState, update } from '../../src/sleigh';
import { createRunState } from '../../src/state';

const frame = fc.record({
  dt: fc.double({ min: 0.001, max: 0.1, noNaN: true }),
  steer: fc.double({ min: -1, max: 1, noNaN: true }),
});

function setup(start = 0) {
  const runState = createRunState();
  runState.phase = 'racing';
  const sleigh = createSleighState(new THREE.Group());
  sleigh.position = start;
  return { runState, sleigh };
}

describe('Property 20: Lateral position stays in range and holds at the limit', () => {
  /**
   * **Validates: Requirements 6.3, 6.4**
   */
  it('keeps position within ±LANE_HALF_WIDTH for any frame sequence', () => {
    fc.assert(
      fc.property(fc.array(frame, { minLength: 1, maxLength: 200 }), (frames) => {
        const { runState, sleigh } = setup();
        for (const { dt, steer } of frames) {
          update(dt, runState, { steer, action: false }, sleigh);
          expect(sleigh.position).toBeGreaterThanOrEqual(-LANE_HALF_WIDTH);
          expect(sleigh.position).toBeLessThanOrEqual(LANE_HALF_WIDTH);
        }
      }),
      { numRuns: 100 },
    );
  });

  /**
   * **Validates: Requirements 6.3, 6.4**
   */
  it('holds at a limit while steering outward', () => {
    fc.assert(
      fc.property(
        fc.constantFrom(-1, 1),
        fc.array(
          fc.record({
            dt: fc.double({ min: 0.001, max: 0.1, noNaN: true }),
            mag: fc.double({ min: 0, max: 1, noNaN: true }),
          }),
          { minLength: 1, maxLength: 50 },
        ),
        (side, frames) => {
          const { runState, sleigh } = setup(side * LANE_HALF_WIDTH);
          for (const { dt, mag } of frames) {
            update(dt, runState, { steer: side * mag, action: false }, sleigh);
            expect(sleigh.position).toBe(side * LANE_HALF_WIDTH);
          }
        },
      ),
      { numRuns: 100 },
    );
  });

  /**
   * **Validates: Requirements 6.3, 6.4**
   */
  it('moves off the limit when steering back toward center', () => {
    fc.assert(
      fc.property(
        fc.constantFrom(-1, 1),
        fc.double({ min: 0.001, max: 0.1, noNaN: true }),
        fc.double({ min: 0.05, max: 1, noNaN: true }),
        (side, dt, mag) => {
          const { runState, sleigh } = setup(side * LANE_HALF_WIDTH);
          update(dt, runState, { steer: -side * mag, action: false }, sleigh);
          expect(Math.abs(sleigh.position)).toBeLessThan(LANE_HALF_WIDTH);
          expect(Math.sign(sleigh.position)).toBe(side);
        },
      ),
      { numRuns: 100 },
    );
  });
});
