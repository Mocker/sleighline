// Feature: sleighline-core-game-loop, Property 29: Storage failure does not interrupt the run
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as fc from 'fast-check';
import * as THREE from 'three';
import { RESTART_LOCKOUT, RUN_DURATION } from '../../src/config';
import { createSleighState } from '../../src/sleigh';
import { createRunState, update, type UpdateDeps } from '../../src/state';

type Mode = 'getThrows' | 'setThrows' | 'bothThrow' | 'undefined' | 'accessThrows';

const throwing = () => {
  throw new Error('storage failure');
};

function installStorage(mode: Mode): void {
  switch (mode) {
    case 'getThrows':
      vi.stubGlobal('localStorage', { getItem: throwing, setItem: () => undefined });
      break;
    case 'setThrows':
      vi.stubGlobal('localStorage', { getItem: () => null, setItem: throwing });
      break;
    case 'bothThrow':
      vi.stubGlobal('localStorage', { getItem: throwing, setItem: throwing });
      break;
    case 'undefined':
      vi.stubGlobal('localStorage', undefined);
      break;
    case 'accessThrows':
      Object.defineProperty(globalThis, 'localStorage', { get: throwing, configurable: true });
      break;
  }
}

const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  if (original) Object.defineProperty(globalThis, 'localStorage', original);
  else delete (globalThis as Record<string, unknown>).localStorage;
});

describe('Property 29: Storage failure does not interrupt the run', () => {
  /**
   * **Validates: Requirements 9.7**
   */
  it('runs reach done, never throw or log, and keep the best score in memory', () => {
    fc.assert(
      fc.property(
        fc.constantFrom<Mode>('getThrows', 'setThrows', 'bothThrow', 'undefined', 'accessThrows'),
        fc.array(fc.integer({ min: 0, max: 20000 }), { minLength: 1, maxLength: 4 }),
        (mode, distances) => {
          const errSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
          const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
          try {
            installStorage(mode);

            let target = 0;
            const deps: UpdateDeps = {
              sleigh: createSleighState(new THREE.Group()),
              track: {} as UpdateDeps['track'],
              hud: {} as UpdateDeps['hud'],
              input: { steer: 0, action: true },
              fns: {
                sleigh: (_dt, rs) => {
                  if (rs.phase === 'racing') rs.distanceTraveled = target;
                },
                track: () => undefined,
                hud: () => undefined,
              },
            };

            const rs = createRunState();
            expect(rs.highScore).toBe(0);
            let best = 0;

            for (const d of distances) {
              target = d;
              update(0.016, rs, deps); // menu -> racing
              expect(rs.phase).toBe('racing');
              update(RUN_DURATION, rs, deps); // time runs out
              expect(rs.phase).toBe('done');
              best = Math.max(best, rs.score);
              expect(rs.score).toBe(d);
              expect(rs.highScore).toBe(best);
              update(RESTART_LOCKOUT + 1, rs, deps); // done -> menu
              expect(rs.phase).toBe('menu');
              expect(rs.highScore).toBe(best);
            }

            expect(errSpy).not.toHaveBeenCalled();
            expect(warnSpy).not.toHaveBeenCalled();
          } finally {
            vi.unstubAllGlobals();
            vi.restoreAllMocks();
            if (original) Object.defineProperty(globalThis, 'localStorage', original);
            else delete (globalThis as Record<string, unknown>).localStorage;
          }
        },
      ),
      { numRuns: 100 },
    );
  });
});
