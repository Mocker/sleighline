// Feature: sleighline-core-game-loop, Property 28: High score storage keeps the maximum
// **Validates: Requirements 9.6**
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fc from 'fast-check';
import * as THREE from 'three';
import { HIGH_SCORE_STORAGE_KEY, RUN_DURATION } from '../../src/config';
import { createSleighState } from '../../src/sleigh';
import { createRunState, update, type UpdateDeps } from '../../src/state';

function makeFakeStorage() {
  const store = new Map<string, string>();
  const setItem = vi.fn((k: string, v: string) => {
    store.set(k, String(v));
  });
  return {
    store,
    setItem,
    getItem: (k: string) => (store.has(k) ? (store.get(k) as string) : null),
    removeItem: (k: string) => void store.delete(k),
    clear: () => store.clear(),
  };
}

describe('Property 28: High score storage keeps the maximum', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('stored value equals the max score so far, written only on strict improvement', () => {
    fc.assert(
      fc.property(fc.array(fc.integer({ min: 0, max: 100000 }), { minLength: 1, maxLength: 12 }), (scores) => {
        const storage = makeFakeStorage();
        vi.stubGlobal('localStorage', storage);

        const rs = createRunState();
        let target = 0;
        const deps: UpdateDeps = {
          sleigh: createSleighState(new THREE.Group()),
          track: {} as UpdateDeps['track'],
          hud: {} as UpdateDeps['hud'],
          input: { steer: 0, action: true },
          fns: {
            sleigh: (_dt, state) => {
              if (state.phase === 'racing') state.distanceTraveled = target;
            },
            track: () => {},
            hud: () => {},
          },
        };

        let max = 0;
        let expectedWrites = 0;
        for (const s of scores) {
          target = s;
          // menu -> racing -> done in one frame (dt covers the whole run)
          update(RUN_DURATION, rs, deps);
          expect(rs.phase).toBe('done');
          expect(rs.score).toBe(s);

          if (s > max) {
            max = s;
            expectedWrites++;
          }
          expect(storage.setItem).toHaveBeenCalledTimes(expectedWrites);
          expect(rs.highScore).toBe(max);
          const stored = storage.getItem(HIGH_SCORE_STORAGE_KEY);
          expect(stored === null ? 0 : Number(stored)).toBe(max);

          // done -> menu after the restart lockout
          update(2, rs, deps);
          expect(rs.phase).toBe('menu');
        }
      }),
      { numRuns: 100 },
    );
  });
});
