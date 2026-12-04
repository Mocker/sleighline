// Feature: sleighline-core-game-loop, Property 26: Timer reaching zero ends the run with a consistent summary
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as fc from 'fast-check';
import * as THREE from 'three';
import { HIGH_SCORE_STORAGE_KEY } from '../../src/config';
import { createSleighState } from '../../src/sleigh';
import { computeScore, createRunState, update, type UpdateDeps } from '../../src/state';

function makeFakeStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
    setItem: (k: string, v: string) => void store.set(k, String(v)),
    removeItem: (k: string) => void store.delete(k),
    clear: () => store.clear(),
  };
}

describe('Property 26: Timer reaching zero ends the run with a consistent summary', () => {
  let storage: ReturnType<typeof makeFakeStorage>;
  beforeEach(() => {
    storage = makeFakeStorage();
    vi.stubGlobal('localStorage', storage);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  /**
   * **Validates: Requirements 9.4**
   */
  it('ends in done with a score consistent with the frozen summary fields', () => {
    fc.assert(
      fc.property(
        fc.double({ min: 0.001, max: 0.1, noNaN: true }), // dt
        fc.double({ min: 0, max: 1, noNaN: true }), // fraction of dt left (<= dt reaches zero)
        fc.double({ min: 0, max: 50000, noNaN: true }), // distance
        fc.integer({ min: 0, max: 200 }), // perfectCount
        fc.integer({ min: 0, max: 200 }), // coal
        fc.integer({ min: 0, max: 100000 }), // prior high score
        fc.double({ min: 0, max: 1000, noNaN: true }), // clock
        (dt, frac, distance, perfectCount, coal, priorHigh, clock) => {
          storage.clear();
          const rs = createRunState();
          rs.phase = 'racing';
          rs.timeRemaining = dt * frac; // <= dt, so this frame reaches zero
          rs.distanceTraveled = distance;
          rs.perfectCount = perfectCount;
          rs.coal = coal;
          rs.highScore = priorHigh;
          rs.clock = clock;

          const noop = vi.fn();
          const deps = {
            sleigh: createSleighState(new THREE.Group()),
            track: {},
            hud: {},
            input: { steer: 0, action: false },
            fns: { sleigh: noop, track: noop, hud: noop },
          } as unknown as UpdateDeps;

          update(dt, rs, deps);

          expect(rs.phase).toBe('done');
          expect(rs.timeRemaining).toBe(0);
          expect(rs.doneAt).toBeCloseTo(clock + dt, 9);
          expect(rs.score).toBe(computeScore(rs));
          expect(rs.highScore).toBeGreaterThanOrEqual(rs.score);
          expect(rs.highScore).toBeGreaterThanOrEqual(priorHigh);
          // Summary fields shown by the HUD are unchanged by finishing.
          expect(rs.distanceTraveled).toBe(distance);
          expect(rs.perfectCount).toBe(perfectCount);
          expect(rs.coal).toBe(coal);
          // High score persisted exactly when a new best was set.
          if (rs.score > priorHigh) {
            expect(storage.getItem(HIGH_SCORE_STORAGE_KEY)).toBe(String(rs.score));
          } else {
            expect(rs.highScore).toBe(priorHigh);
          }

          // Further done frames keep the summary stable.
          const snapshot = { d: rs.distanceTraveled, p: rs.perfectCount, c: rs.coal, h: rs.highScore, s: rs.score };
          update(dt, rs, deps);
          expect({ d: rs.distanceTraveled, p: rs.perfectCount, c: rs.coal, h: rs.highScore, s: rs.score }).toEqual(
            snapshot,
          );
        },
      ),
      { numRuns: 100 },
    );
  });
});
