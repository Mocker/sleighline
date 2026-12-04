// Feature: sleighline-core-game-loop, Property 30: Menu and done scrolling is independent of the sleigh
import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import * as THREE from 'three';
import { MENU_SCROLL_SPEED, SEGMENT_COUNT, SEGMENT_LENGTH } from '../../src/config';
import { createRunState } from '../../src/state';
import { createTrack, scrollSpeed, update } from '../../src/track';

const PERIOD = SEGMENT_COUNT * SEGMENT_LENGTH;

describe('Property 30: Menu and done scrolling is independent of the sleigh', () => {
  /**
   * **Validates: Requirements 9.8**
   */
  it('scrolls by MENU_SCROLL_SPEED * dt in menu/done regardless of speed and distance', () => {
    fc.assert(
      fc.property(
        fc.constantFrom('menu' as const, 'done' as const),
        fc.double({ min: 0, max: 200, noNaN: true }),
        fc.double({ min: 0, max: 100000, noNaN: true }),
        fc.double({ min: 0, max: 0.1, noNaN: true }),
        (phase, speed, distance, dt) => {
          const runState = createRunState();
          runState.phase = phase;
          runState.speed = speed;
          runState.distanceTraveled = distance;
          const track = createTrack(new THREE.Scene());

          expect(scrollSpeed(runState)).toBe(MENU_SCROLL_SPEED);

          const beforeScroll = track.scrollDistance;
          const beforeZ = track.segments.map((s) => s.zOffset);
          update(dt, runState, track);

          const expected = MENU_SCROLL_SPEED * dt;
          expect(track.scrollDistance - beforeScroll).toBeCloseTo(expected, 9);
          track.segments.forEach((s, i) => {
            // A recycled segment jumps forward by exactly one full pool length.
            const shift = beforeZ[i] - s.zOffset;
            const residual = (((shift - expected) % PERIOD) + PERIOD) % PERIOD;
            expect(Math.min(residual, PERIOD - residual)).toBeLessThan(1e-6);
          });
        },
      ),
      { numRuns: 100 },
    );
  });
});
