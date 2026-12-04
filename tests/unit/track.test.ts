import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { COLOR_RED, SCENERY_PER_SIDE, SEGMENT_COUNT } from '../../src/config';
import { createTrack } from '../../src/track';

function meshes(group: THREE.Group): THREE.Mesh[] {
  return group.children.filter((c): c is THREE.Mesh => (c as THREE.Mesh).isMesh);
}

describe('createTrack segment composition', () => {
  it('builds each segment with a road, two edge lines, and scenery meshes (Requirement 5.4)', () => {
    const track = createTrack(new THREE.Scene());
    expect(track.segments).toHaveLength(SEGMENT_COUNT);
    for (const seg of track.segments) {
      expect(seg.road.isMesh).toBe(true);
      expect(seg.edgeLines).toHaveLength(2);
      expect(seg.scenery).toHaveLength(SCENERY_PER_SIDE * 2);
      for (const item of seg.scenery) {
        expect(item.building.isMesh).toBe(true);
        expect(item.light.isMesh).toBe(true);
      }
      // road + 2 edge lines + (building + light) per scenery item
      expect(meshes(seg.group)).toHaveLength(1 + 2 + seg.scenery.length * 2);
    }
  });

  it('shares geometry and material instances across all segments', () => {
    const track = createTrack(new THREE.Scene());
    const first = track.segments[0];
    for (const seg of track.segments) {
      expect(seg.road.geometry).toBe(first.road.geometry);
      expect(seg.road.material).toBe(first.road.material);
      for (const line of seg.edgeLines) {
        expect(line.geometry).toBe(first.edgeLines[0].geometry);
        expect(line.material).toBe(first.edgeLines[0].material);
      }
      for (const item of seg.scenery) {
        expect(item.building.geometry).toBe(first.scenery[0].building.geometry);
        expect(item.building.material).toBe(first.scenery[0].building.material);
        expect(item.light.geometry).toBe(first.scenery[0].light.geometry);
        expect(item.light.material).toBe(first.scenery[0].light.material);
      }
    }
  });

  it('sets scene.background and scene.fog (Requirement 5.5)', () => {
    const scene = new THREE.Scene();
    createTrack(scene);
    expect(scene.background).toBeInstanceOf(THREE.Color);
    expect(scene.fog).toBeInstanceOf(THREE.Fog);
  });

  it('does not use COLOR_RED on any track material (Requirement 5.7)', () => {
    const track = createTrack(new THREE.Scene());
    const seg = track.segments[0];
    const mats = [seg.road, seg.edgeLines[0], seg.scenery[0].building, seg.scenery[0].light].map(
      (m) => m.material as THREE.MeshBasicMaterial,
    );
    for (const mat of mats) expect(mat.color.getHex()).not.toBe(COLOR_RED);
  });
});
