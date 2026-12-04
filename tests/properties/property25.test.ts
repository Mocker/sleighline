// Feature: sleighline-core-game-loop, Property 25: Timer counts down linearly while racing
import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import * as THREE from 'three';
import { createRunState, update, type UpdateDeps } from '../../src/state';
import { createSleighState } from '../../src/sleigh';

describe('Property 25: Timer counts down linearly while racing', () => {
  /**
   * **Validates: Requirements 9.3**
   */
  it('decreases timeRemaining by the sum of dt and stays racing until it reaches 0', () => {
    fc.assert(
      fc.property(
        fc.array(fc.double({ min: 0.001, max: 0.1, noNaN: true }), { minLength: 1, maxLength: 60 }),
        fc.double({ min: 0.5, max: 30, noNaN: true }),
        (dts, margin) => {
          const total = dts.reduce((a, b) => a + b, 0);
          const rs = createRunState();
          rs.phase = 'racing';
          const start = total + margin;
          rs.timeRemaining = start;

          const noop = () => {};
          const deps = {
            sleigh: createSleighState(new THREE.Group()),
            track: {} as unknown as UpdateDeps['track'],
            hud: {} as unknown as UpdateDeps['hud'],
            input: { steer: 0, action: false },
            fns: { sleigh: noop, track: noop, hud: noop },
          } as UpdateDeps;

          let elapsed = 0;
          for (const dt of dts) {
            update(dt, rs, deps);
            elapsed += dt;
            expect(rs.phase).toBe('racing');
            expect(rs.timeRemaining).toBeCloseTo(start - elapsed, 9);
          }
          expect(start - rs.timeRemaining).toBeCloseTo(total, 9);

          // Spending the rest of the time ends the run with timeRemaining at 0.
          update(rs.timeRemaining, rs, deps);
          expect(rs.timeRemaining).toBe(0);
          expect(rs.phase).toBe('done');
        },
      ),
      { numRuns: 100 },
    );
  });
});
