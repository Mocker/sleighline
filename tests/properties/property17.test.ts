// Feature: sleighline-core-game-loop, Property 17: No boost or overheat effect outside racing
import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { createSleighState, update } from '../../src/sleigh';
import { createRunState } from '../../src/state';

describe('Property 17: No boost or overheat effect outside racing', () => {
  /**
   * **Validates: Requirements 7.9**
   */
  it('leaves speed, needle, coal, cooldown and counts unchanged in menu/done', () => {
    fc.assert(
      fc.property(
        fc.constantFrom('menu' as const, 'done' as const),
        fc.double({ min: 0, max: 200, noNaN: true }),
        fc.double({ min: 0, max: 1, noNaN: true }),
        fc.integer({ min: 0, max: 1000 }),
        fc.double({ min: 0, max: 5, noNaN: true }),
        fc.double({ min: 0.001, max: 0.1, noNaN: true }),
        fc.double({ min: -1, max: 1, noNaN: true }),
        fc.integer({ min: 0, max: 50 }),
        fc.integer({ min: 0, max: 50 }),
        fc.integer({ min: 0, max: 50 }),
        (phase, speed, needle, coal, cooldown, dt, steer, perfect, weak, overheat) => {
          const runState = createRunState();
          runState.phase = phase;
          runState.speed = speed;
          runState.needle = needle;
          runState.coal = coal;
          runState.perfectCount = perfect;
          runState.weakCount = weak;
          runState.overheatCount = overheat;
          const sleigh = createSleighState({ rotation: { z: 0 } } as never);
          sleigh.speed = speed;
          sleigh.needle = needle;
          sleigh.cooldown = cooldown;

          update(dt, runState, { steer, action: true }, sleigh);

          expect(sleigh.speed).toBe(speed);
          expect(sleigh.needle).toBe(needle);
          expect(sleigh.cooldown).toBe(cooldown);
          expect(runState.speed).toBe(speed);
          expect(runState.needle).toBe(needle);
          expect(runState.coal).toBe(coal);
          expect(runState.perfectCount).toBe(perfect);
          expect(runState.weakCount).toBe(weak);
          expect(runState.overheatCount).toBe(overheat);
          expect(runState.lastEvent).toBeNull();
        },
      ),
      { numRuns: 200 },
    );
  });
});
