// Feature: sleighline-core-game-loop, Property 27: Restart is locked out until the configured duration elapses
import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import * as THREE from 'three';
import { RESTART_LOCKOUT } from '../../src/config';
import { createSleighState } from '../../src/sleigh';
import { createRunState, update, type UpdateDeps } from '../../src/state';
import type { HudHandle } from '../../src/hud';
import type { TrackState } from '../../src/track';

function makeDeps(action: boolean): UpdateDeps {
  return {
    sleigh: createSleighState(new THREE.Group()),
    track: {} as TrackState,
    hud: {} as HudHandle,
    input: { steer: 0, action },
    fns: { sleigh: () => {}, track: () => {}, hud: () => {} },
  };
}

describe('Property 27: Restart is locked out until the configured duration elapses', () => {
  /**
   * **Validates: Requirements 9.5**
   */
  it('ignores ACTION before RESTART_LOCKOUT has elapsed since doneAt, and restarts to menu at/after it', () => {
    fc.assert(
      fc.property(
        fc.double({ min: 0, max: 1000, noNaN: true }),
        fc.double({ min: 0.001, max: 0.1, noNaN: true }),
        // Whole-frame elapsed time (after this frame's dt) relative to the lockout.
        fc.double({ min: 0.001, max: 5, noNaN: true }),
        fc.boolean(),
        (doneAt, dt, margin, early) => {
          const rs = createRunState();
          rs.phase = 'done';
          rs.doneAt = doneAt;
          const elapsedAfter = early ? RESTART_LOCKOUT - margin : RESTART_LOCKOUT + margin;
          rs.clock = doneAt + Math.max(0, elapsedAfter - dt);

          // Skip cases where the intended side of the boundary is lost to rounding.
          const actual = rs.clock + dt - doneAt;
          fc.pre(early ? actual < RESTART_LOCKOUT - 1e-6 : actual >= RESTART_LOCKOUT + 1e-6);

          update(dt, rs, makeDeps(true));
          expect(rs.phase).toBe(early ? 'done' : 'menu');
        },
      ),
      { numRuns: 100 },
    );
  });

  it('stays done without ACTION even after the lockout, and unlocks exactly at the lockout', () => {
    const idle = createRunState();
    idle.phase = 'done';
    idle.doneAt = 0;
    idle.clock = RESTART_LOCKOUT * 3;
    update(0.016, idle, makeDeps(false));
    expect(idle.phase).toBe('done');

    const exact = createRunState();
    exact.phase = 'done';
    exact.doneAt = 0;
    exact.clock = RESTART_LOCKOUT - 0.25;
    update(0.25, exact, makeDeps(true));
    expect(exact.phase).toBe('menu');
  });
});
