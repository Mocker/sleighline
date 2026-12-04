// Feature: sleighline-core-game-loop, Property 9: Track pool stays contiguous and within bounds while recycling
import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import * as THREE from 'three';
import { SEGMENT_COUNT, SEGMENT_LENGTH } from '../../src/config';
import { createRunState } from '../../src/state';
import { createTrack, update } from '../../src/track';
import type { TrackState } from '../../src/track';

/** Collects the identities of every geometry/material (road, edge lines, scenery) per segment. */
function identities(track: TrackState): unknown[][] {
  return track.segments.map((seg) => {
    const meshes: THREE.Mesh[] = [seg.road, ...seg.edgeLines];
    for (const item of seg.scenery) meshes.push(item.building, item.light);
    return [seg.group, ...meshes, ...meshes.map((m) => m.geometry), ...meshes.map((m) => m.material)];
  });
}

const stepArb = fc.record({
  dt: fc.double({ min: 0, max: 0.1, noNaN: true }),
  speed: fc.double({ min: 0, max: 60, noNaN: true }),
});

describe('Property 9: track pool contiguity and recycling', () => {
  /** **Validates: Requirements 5.1, 5.2, 5.3** */
  it('keeps SEGMENT_COUNT contiguous segments covering the view and never swaps meshes/materials', () => {
    fc.assert(
      fc.property(fc.array(stepArb, { minLength: 1, maxLength: 300 }), (steps) => {
        const track = createTrack(new THREE.Scene());
        const before = identities(track);
        const run = createRunState();
        run.phase = 'racing';

        for (const { dt, speed } of steps) {
          run.speed = speed;
          update(dt, run, track);

          expect(track.segments.length).toBe(SEGMENT_COUNT);
          const zs = track.segments.map((s) => s.zOffset).sort((a, b) => a - b);
          for (let i = 1; i < zs.length; i++) {
            expect(zs[i] - zs[i - 1]).toBeCloseTo(SEGMENT_LENGTH, 6);
          }
          const farthestEdge = zs[zs.length - 1] + SEGMENT_LENGTH;
          expect(farthestEdge).toBeGreaterThanOrEqual((SEGMENT_COUNT - 2) * SEGMENT_LENGTH - 1e-6);
        }

        const after = identities(track);
        expect(after.length).toBe(before.length);
        for (let s = 0; s < before.length; s++) {
          expect(after[s].length).toBe(before[s].length);
          for (let k = 0; k < before[s].length; k++) {
            expect(after[s][k]).toBe(before[s][k]);
          }
        }
      }),
      { numRuns: 100 },
    );
  });
});
