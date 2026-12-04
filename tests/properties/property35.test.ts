// Feature: sleighline-core-game-loop, Property 35: Chase camera follows the sleigh with bounded, convergent lateral lag
import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { chaseCameraTarget, createCameraPose, lerpCameraX } from '../../src/main';
import { CAMERA_BACK, CAMERA_HEIGHT, CAMERA_LOOK_AHEAD, MAX_FRAME_DELTA } from '../../src/config';

const pos = fc.double({ min: -50, max: 50, noNaN: true });
const dist = fc.double({ min: -1000, max: 1000, noNaN: true });
const dtArb = fc.double({ min: 0.001, max: MAX_FRAME_DELTA, noNaN: true });
const EPS = 1e-9;

describe('Property 35: Chase camera follows the sleigh with bounded, convergent lateral lag', () => {
  /**
   * **Validates: Requirements 11.1, 11.2**
   */
  it('places the camera behind/above the sleigh and looks ahead of it', () => {
    fc.assert(
      fc.property(pos, dist, pos, dtArb, (sx, sz, cx, dt) => {
        const p = chaseCameraTarget(sx, sz, cx, dt, createCameraPose());
        expect(p.y).toBe(CAMERA_HEIGHT);
        expect(p.z).toBeCloseTo(sz - CAMERA_BACK, 9);
        expect(p.lookX).toBe(sx);
        expect(p.lookZ).toBeCloseTo(sz + CAMERA_LOOK_AHEAD, 9);
      }),
      { numRuns: 100 },
    );
  });

  /**
   * **Validates: Requirements 11.1, 11.2**
   */
  it('lateral lag never grows, stays within the initial gap, and converges when sleigh X is held', () => {
    fc.assert(
      fc.property(pos, pos, fc.array(dtArb, { minLength: 1, maxLength: 200 }), (sx, cx0, dts) => {
        const gap0 = Math.abs(cx0 - sx);
        let cx = cx0;
        let prev = gap0;
        for (const dt of dts) {
          cx = chaseCameraTarget(sx, 0, cx, dt, createCameraPose()).x;
          const gap = Math.abs(cx - sx);
          expect(gap).toBeLessThanOrEqual(prev + EPS);
          expect(gap).toBeLessThanOrEqual(gap0 + EPS);
          prev = gap;
        }
        // Long run at a fixed 1/60 step converges to ~0.
        let c = cx0;
        for (let i = 0; i < 600; i++) c = lerpCameraX(c, sx, 1 / 60);
        expect(Math.abs(c - sx)).toBeLessThanOrEqual(gap0 * 1e-6 + 1e-9);
      }),
      { numRuns: 100 },
    );
  });

  /**
   * **Validates: Requirements 11.1, 11.2**
   */
  it('camera X never overshoots the sleigh and lag is bounded by sleigh travel while it moves', () => {
    fc.assert(
      fc.property(pos, fc.array(fc.tuple(pos, dtArb), { minLength: 1, maxLength: 100 }), (start, steps) => {
        let cx = start;
        let lo = start;
        let hi = start;
        for (const [sx, dt] of steps) {
          lo = Math.min(lo, sx);
          hi = Math.max(hi, sx);
          const before = cx;
          cx = lerpCameraX(cx, sx, dt);
          // Moves toward target without crossing it.
          expect(Math.abs(cx - sx)).toBeLessThanOrEqual(Math.abs(before - sx) + EPS);
          // Camera stays within the hull of all sleigh X values seen (and its start).
          expect(cx).toBeGreaterThanOrEqual(lo - EPS);
          expect(cx).toBeLessThanOrEqual(hi + EPS);
        }
      }),
      { numRuns: 100 },
    );
  });
});
