// Obstacles: drones (collision), ice patches (reduced steering), invulnerability and screen shake.
// Placement is seeded and deterministic; markers use shared primitive geometry and are preallocated.
// Update writes only to RunState and marker transforms; it allocates nothing per frame.
import * as THREE from 'three';
import {
  COLOR_ICE, COLOR_RED, ICE_BLOB_MIN_RADIUS, ICE_BLOB_VARIANTS, ICE_OPACITY, DRONE_COLLISION_RADIUS, DRONE_HOVER_HEIGHT, DRONE_SPEED_LOSS, ICE_PATCH_COLLISION_RADIUS,
  ICE_STEERING_FACTOR, INVULNERABILITY_DURATION, LANE_HALF_WIDTH, OBSTACLE_DRONE_CHANCE, OBSTACLE_SEED,
  OBSTACLE_SPACING, OBSTACLE_TRACK_LENGTH, OBSTACLE_VISIBLE_AHEAD, OBSTACLE_VISIBLE_BEHIND, PROP_SPRITE_HEIGHT,
  SHAKE_DURATION, SHAKE_FREQUENCY, SHAKE_MAGNITUDE,
} from './config';
import { makeSprite } from './props';
import { setEventIfHigherPriority, type RunState } from './state';
import { createSeededRng } from './track';

export interface Drone { trackDistance: number; lane: number; marker: THREE.Object3D }
export interface IcePatch { trackDistance: number; lane: number; marker: THREE.Object3D }

export interface ObstaclesState {
  drones: Drone[];
  icePatches: IcePatch[];
}

/** Squared planar distance between the sleigh and an obstacle. */
function distSq(trackDistance: number, laneOffset: number, obsDistance: number, obsLane: number): number {
  const dz = obsDistance - trackDistance;
  const dx = obsLane - laneOffset;
  return dx * dx + dz * dz;
}

/**
 * Flat irregular puddle: a closed outline whose radius wobbles between ICE_BLOB_MIN_RADIUS and 1 of
 * ICE_PATCH_COLLISION_RADIUS, so the visible patch never extends past the area that slows the sleigh.
 */
function makeIceBlob(rng: () => number): THREE.BufferGeometry {
  const points = 18;
  // Three random sine harmonics give a smooth, lumpy outline.
  const phase = [rng() * 6.28, rng() * 6.28, rng() * 6.28];
  const amp = [0.5 + rng() * 0.5, 0.3 + rng() * 0.4, 0.2 + rng() * 0.3];
  const ampSum = amp[0] + amp[1] + amp[2];
  const shape = new THREE.Shape();
  for (let i = 0; i < points; i++) {
    const a = (i / points) * Math.PI * 2;
    const wobble = (amp[0] * Math.sin(2 * a + phase[0]) + amp[1] * Math.sin(3 * a + phase[1]) + amp[2] * Math.sin(5 * a + phase[2])) / ampSum; // -1..1
    const r = ICE_PATCH_COLLISION_RADIUS * (ICE_BLOB_MIN_RADIUS + (1 - ICE_BLOB_MIN_RADIUS) * (wobble * 0.5 + 0.5));
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  const geo = new THREE.ShapeGeometry(shape);
  geo.rotateX(-Math.PI / 2); // lay flat, facing up
  return geo;
}

export function createObstacles(scene: THREE.Scene): ObstaclesState {
  const droneGeo = new THREE.BoxGeometry(DRONE_COLLISION_RADIUS * 1.6, DRONE_COLLISION_RADIUS * 0.5, DRONE_COLLISION_RADIUS * 1.6);
  const droneMat = new THREE.MeshBasicMaterial({ color: COLOR_RED });
  const iceGeos: THREE.BufferGeometry[] = [];
  for (let v = 0; v < ICE_BLOB_VARIANTS; v++) iceGeos.push(makeIceBlob(createSeededRng(OBSTACLE_SEED + 101 * (v + 1))));
  const iceMat = new THREE.MeshBasicMaterial({ color: COLOR_ICE, transparent: true, opacity: ICE_OPACITY, depthWrite: false });

  const rng = createSeededRng(OBSTACLE_SEED);
  const drones: Drone[] = [];
  const icePatches: IcePatch[] = [];
  let d = OBSTACLE_SPACING;
  while (d < OBSTACLE_TRACK_LENGTH) {
    const lane = (rng() * 2 - 1) * LANE_HALF_WIDTH;
    const isDrone = rng() < OBSTACLE_DRONE_CHANCE;
    let marker: THREE.Object3D;
    if (isDrone) {
      marker = makeSprite('drone', PROP_SPRITE_HEIGHT.drone, new THREE.Mesh(droneGeo, droneMat));
    } else {
      marker = new THREE.Mesh(iceGeos[Math.floor(rng() * ICE_BLOB_VARIANTS)], iceMat);
      marker.rotation.y = rng() * Math.PI * 2;
    }
    marker.visible = false;
    scene.add(marker);
    (isDrone ? drones : icePatches).push({ trackDistance: d, lane, marker });
    d += OBSTACLE_SPACING * (0.75 + rng() * 0.5);
  }
  return { drones, icePatches };
}

/** Obstacles are static and the collision/steering state lives in RunState, so reset only hides markers. */
export function resetObstacles(state: ObstaclesState): void {
  for (let i = 0; i < state.drones.length; i++) state.drones[i].marker.visible = false;
  for (let i = 0; i < state.icePatches.length; i++) state.icePatches[i].marker.visible = false;
}

/** ICE_STEERING_FACTOR while on an ice patch, otherwise 1. Independent of speed, score, and invulnerability. */
export function steeringFactor(trackDistance: number, laneOffset: number, icePatches: readonly IcePatch[]): number {
  const r2 = ICE_PATCH_COLLISION_RADIUS * ICE_PATCH_COLLISION_RADIUS;
  for (let i = 0; i < icePatches.length; i++) {
    const p = icePatches[i];
    if (distSq(trackDistance, laneOffset, p.trackDistance, p.lane) <= r2) return ICE_STEERING_FACTOR;
  }
  return 1;
}

/** Scalar lateral shake offset: 0 at rest, magnitude never above SHAKE_MAGNITUDE, fading over SHAKE_DURATION. */
export function shakeOffset(shakeRemaining: number): number {
  if (!(shakeRemaining > 0)) return 0;
  const t = Math.min(shakeRemaining, SHAKE_DURATION) / SHAKE_DURATION;
  return Math.sin(shakeRemaining * SHAKE_FREQUENCY) * SHAKE_MAGNITUDE * t;
}

function placeMarkers(items: readonly (Drone | IcePatch)[], y: number, distance: number): void {
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    const z = it.trackDistance - distance;
    const visible = z >= -OBSTACLE_VISIBLE_BEHIND && z <= OBSTACLE_VISIBLE_AHEAD;
    it.marker.visible = visible;
    if (visible) it.marker.position.set(-it.lane, y, z); // steer-space lane -> mirrored world X
  }
}

export function update(dt: number, runState: RunState, state: ObstaclesState): void {
  if (runState.phase === 'menu') {
    resetObstacles(state); // no obstacles in the menu
    return;
  }
  if (runState.phase !== 'racing') return;

  runState.invulnerableRemaining = Math.max(0, runState.invulnerableRemaining - dt);
  runState.shakeRemaining = Math.max(0, runState.shakeRemaining - dt);

  const dist = runState.distanceTraveled;
  const lane = runState.laneOffset;

  if (runState.invulnerableRemaining === 0) {
    const r2 = DRONE_COLLISION_RADIUS * DRONE_COLLISION_RADIUS;
    for (let i = 0; i < state.drones.length; i++) {
      const dr = state.drones[i];
      if (distSq(dist, lane, dr.trackDistance, dr.lane) <= r2) {
        runState.multiplier = 1;
        runState.speedLossPending = DRONE_SPEED_LOSS;
        runState.invulnerableRemaining = INVULNERABILITY_DURATION;
        runState.shakeRemaining = SHAKE_DURATION;
        setEventIfHigherPriority(runState, 'drone');
        break;
      }
    }
  }

  runState.iceSteerFactor = steeringFactor(dist, lane, state.icePatches);

  placeMarkers(state.drones, DRONE_HOVER_HEIGHT, dist);
  placeMarkers(state.icePatches, 0.03, dist);
}
