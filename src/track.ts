// Endless recycled track: a fixed pool of segments scrolls toward the sleigh (which stays near z=0).
// Pure scroll/recycle logic is exported separately from scene construction so it can be tested without WebGL.
import * as THREE from 'three';
import {
  BUILDING_DEPTH, BUILDING_HEIGHT_RANGE, BUILDING_LINE_COLUMNS, BUILDING_LINE_FLOORS, COLOR_BUILDING_LINE, BUILDING_MIN_HEIGHT, BUILDING_MIN_WIDTH, BUILDING_WIDTH_RANGE,
  COLOR_BUILDING, COLOR_GOLD, COLOR_NEON, COLOR_NIGHT_SKY, COLOR_ROAD, EDGE_LINE_HEIGHT, EDGE_LINE_WIDTH,
  FOG_FAR, FOG_NEAR, LIGHT_SIZE, MENU_SCROLL_SPEED, ROAD_THICKNESS, ROAD_WIDTH, SCENERY_PER_SIDE, SCENERY_SEED,
  SCENERY_SIDE_OFFSET, SCENERY_VARIANT_COUNT, SEGMENT_COUNT, SEGMENT_LENGTH, SEGMENT_RECYCLE_DISTANCE,
} from './config';
import type { RunState } from './state';

export interface SceneryItem {
  readonly building: THREE.Mesh;
  readonly light: THREE.Mesh;
  readonly side: number; // -1 or 1
  readonly index: number;
}

export interface Segment {
  readonly group: THREE.Group;
  readonly road: THREE.Mesh;
  readonly edgeLines: readonly THREE.Mesh[];
  readonly scenery: readonly SceneryItem[];
  zOffset: number; // world Z of this segment's near edge
  sceneryVariant: number;
}

export interface TrackState {
  readonly segments: Segment[];
  readonly rng: () => number;
  scrollDistance: number; // total distance scrolled since creation
}

/** Seeded PRNG (mulberry32). Returns floats in [0, 1). */
export function createSeededRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Deterministic value in [0, 1) from variant/item indices; allocation-free. */
function hash01(variant: number, index: number, salt: number): number {
  const s = Math.sin(variant * 12.9898 + index * 78.233 + salt * 37.719) * 43758.5453;
  return s - Math.floor(s);
}

export function nextVariant(rng: () => number): number {
  return Math.floor(rng() * SCENERY_VARIANT_COUNT);
}

/** Distance the world scrolls per second for the current phase. */
export function scrollSpeed(runState: RunState): number {
  return runState.phase === 'racing' ? runState.speed + runState.speedBonus : MENU_SCROLL_SPEED;
}

/** Re-poses existing scenery meshes for a variant. Mutates transforms only. */
function applyVariant(segment: Segment): void {
  const v = segment.sceneryVariant;
  const sideX = ROAD_WIDTH / 2 + SCENERY_SIDE_OFFSET;
  const slot = SEGMENT_LENGTH / SCENERY_PER_SIDE;
  for (let i = 0; i < segment.scenery.length; i++) {
    const item = segment.scenery[i];
    const w = BUILDING_MIN_WIDTH + hash01(v, i, 1) * BUILDING_WIDTH_RANGE;
    const h = BUILDING_MIN_HEIGHT + hash01(v, i, 2) * BUILDING_HEIGHT_RANGE;
    const z = item.index * slot + slot / 2 + (hash01(v, i, 3) - 0.5) * (slot - w);
    const x = item.side * (sideX + w / 2);
    item.building.scale.set(w, h, BUILDING_DEPTH);
    item.building.position.set(x, h / 2, z);
    item.light.position.set(x - item.side * (w / 2 + LIGHT_SIZE / 2), h * hash01(v, i, 4), z);
  }
}

function syncSegment(segment: Segment): void {
  segment.group.position.z = segment.zOffset;
}

/**
 * Wireframe lines for a unit box (centered, side length 1): floor lines and column lines on the four
 * side faces plus the top outline. Built once and shared; scaling the building mesh scales the lines.
 * Pushed out 0.3% so the lines sit just in front of the box faces (no z-fighting).
 */
export function createBuildingLineGeometry(floors: number, columns: number): THREE.BufferGeometry {
  const o = 0.5 * 1.003;
  const v: number[] = [];
  const seg = (a: number[], b: number[]): void => { v.push(a[0], a[1], a[2], b[0], b[1], b[2]); };
  for (const s of [-1, 1]) {
    for (let i = 0; i <= floors; i++) {
      const y = -0.5 + i / floors;
      seg([-o, y, s * o], [o, y, s * o]); // faces at +/-z
      seg([s * o, y, -o], [s * o, y, o]); // faces at +/-x
    }
    for (let i = 0; i <= columns; i++) {
      const u = -o + (2 * o * i) / columns;
      seg([u, -0.5, s * o], [u, 0.5, s * o]);
      seg([s * o, -0.5, u], [s * o, 0.5, u]);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  return geo;
}

export function createTrack(scene: THREE.Scene): TrackState {
  scene.background = new THREE.Color(COLOR_NIGHT_SKY);
  scene.fog = new THREE.Fog(COLOR_NIGHT_SKY, FOG_NEAR, FOG_FAR);

  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  const roadGeo = new THREE.BoxGeometry(ROAD_WIDTH, ROAD_THICKNESS, SEGMENT_LENGTH);
  const edgeGeo = new THREE.BoxGeometry(EDGE_LINE_WIDTH, EDGE_LINE_HEIGHT, SEGMENT_LENGTH);
  const lightGeo = new THREE.BoxGeometry(LIGHT_SIZE, LIGHT_SIZE, LIGHT_SIZE);
  const roadMat = new THREE.MeshBasicMaterial({ color: COLOR_ROAD });
  const edgeMat = new THREE.MeshBasicMaterial({ color: COLOR_NEON });
  const buildingMat = new THREE.MeshBasicMaterial({ color: COLOR_BUILDING });
  const lightMat = new THREE.MeshBasicMaterial({ color: COLOR_GOLD });
  const lineGeo = createBuildingLineGeometry(BUILDING_LINE_FLOORS, BUILDING_LINE_COLUMNS);
  const lineMat = new THREE.LineBasicMaterial({ color: COLOR_BUILDING_LINE });

  const rng = createSeededRng(SCENERY_SEED);
  const segments: Segment[] = [];
  for (let s = 0; s < SEGMENT_COUNT; s++) {
    const group = new THREE.Group();
    const road = new THREE.Mesh(roadGeo, roadMat);
    road.position.set(0, -ROAD_THICKNESS / 2, SEGMENT_LENGTH / 2);
    group.add(road);

    const edgeLines: THREE.Mesh[] = [];
    for (const side of [-1, 1]) {
      const line = new THREE.Mesh(edgeGeo, edgeMat);
      line.position.set(side * (ROAD_WIDTH / 2 - EDGE_LINE_WIDTH / 2), EDGE_LINE_HEIGHT / 2, SEGMENT_LENGTH / 2);
      group.add(line);
      edgeLines.push(line);
    }

    const scenery: SceneryItem[] = [];
    for (const side of [-1, 1]) {
      for (let i = 0; i < SCENERY_PER_SIDE; i++) {
        const building = new THREE.Mesh(unitBox, buildingMat);
        building.add(new THREE.LineSegments(lineGeo, lineMat));
        const light = new THREE.Mesh(lightGeo, lightMat);
        group.add(building, light);
        scenery.push({ building, light, side, index: i });
      }
    }

    const segment: Segment = {
      group, road, edgeLines, scenery,
      zOffset: (s - 1) * SEGMENT_LENGTH, // first segment starts one length behind the sleigh
      sceneryVariant: nextVariant(rng),
    };
    applyVariant(segment);
    syncSegment(segment);
    scene.add(group);
    segments.push(segment);
  }
  return { segments, rng, scrollDistance: 0 };
}

/** Scrolls the world by `distance` and recycles segments that fall too far behind. No allocation. */
export function advanceTrack(track: TrackState, distance: number): void {
  const segs = track.segments;
  track.scrollDistance += distance;
  for (let i = 0; i < segs.length; i++) segs[i].zOffset -= distance;

  // Bounded: each pass recycles one segment, at most segs.length passes.
  for (let pass = 0; pass < segs.length; pass++) {
    let rear = segs[0];
    let farZ = segs[0].zOffset;
    for (let i = 1; i < segs.length; i++) {
      if (segs[i].zOffset < rear.zOffset) rear = segs[i];
      if (segs[i].zOffset > farZ) farZ = segs[i].zOffset;
    }
    if (rear.zOffset + SEGMENT_LENGTH >= -SEGMENT_RECYCLE_DISTANCE) break;
    rear.zOffset = farZ + SEGMENT_LENGTH;
    rear.sceneryVariant = nextVariant(track.rng);
    applyVariant(rear);
  }
  for (let i = 0; i < segs.length; i++) syncSegment(segs[i]);
}

export function update(dt: number, runState: RunState, track: TrackState): void {
  advanceTrack(track, scrollSpeed(runState) * dt);
}
