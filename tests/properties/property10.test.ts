// Feature: sleighline-core-game-loop, Property 10: Scenery variant sequence is deterministic under a fixed seed
import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import * as THREE from 'three';
import { SEGMENT_LENGTH } from '../../src/config';
import { advanceTrack, createTrack } from '../../src/track';

describe('Property 10: deterministic scenery', () => {
  /** **Validates: Requirements 5.6** */
  it('produces identical variant sequences for identical advances and keeps scenery references', () => {
    fc.assert(
      fc.property(
        fc.array(fc.double({ min: 0, max: SEGMENT_LENGTH * 3, noNaN: true }), { minLength: 1, maxLength: 40 }),
        (steps) => {
          const a = createTrack(new THREE.Scene());
          const b = createTrack(new THREE.Scene());
          const refs = a.segments.map((s) => s.scenery.map((it) => [it.building, it.light]));
          const seqA: number[][] = [];
          const seqB: number[][] = [];
          for (const d of steps) {
            advanceTrack(a, d);
            advanceTrack(b, d);
            seqA.push(a.segments.map((s) => s.sceneryVariant));
            seqB.push(b.segments.map((s) => s.sceneryVariant));
          }
          expect(seqA).toEqual(seqB);
          a.segments.forEach((s, i) => {
            expect(s.scenery.length).toBe(refs[i].length);
            s.scenery.forEach((it, j) => {
              expect(it.building).toBe(refs[i][j][0]);
              expect(it.light).toBe(refs[i][j][1]);
              expect(s.group.children).toContain(it.building);
              expect(s.group.children).toContain(it.light);
            });
          });
        },
      ),
      { numRuns: 100 },
    );
  });
});
