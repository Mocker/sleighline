// Sleigh state, per-frame update logic, and the Sleigh_Loader (model load,
// normalization, material assignment, procedural fallback).
// line-limit-exception (Req 1.7): the loader and procedural trim are kept here because the design
// makes it a sub-component of sleigh.ts; it lives in the clearly marked
// '--- Sleigh_Loader ---' section at the bottom. No top-level DOM/WebGL access,
// so the module imports cleanly under vitest's node environment.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import {
  BOOST_COOLDOWN,
  BOOST_DECAY_RATE,
  BOOST_OVERSHOOT,
  COLOR_GOLD,
  COLOR_RED,
  PERFECT_BOOST_BONUS_DURATION,
  PERFECT_BOOST_BONUS_SPEED,
  FALLBACK_SLEIGH,
  LANE_HALF_WIDTH,
  NEEDLE_SWEEP_RATE,
  OVERHEAT_COAL_PENALTY,
  OVERHEAT_SPEED_LOSS,
  PERFECT_BOOST_GAIN,
  SLEIGH_ACCELERATION,
  SLEIGH_BASE_SPEED,
  SLEIGH_FORWARD_AXIS,
  SLEIGH_LENGTH,
  SLEIGH_MATERIAL,
  SLEIGH_MAX_BANK,
  SLEIGH_MAX_SPEED,
  SLEIGH_MIN_SPEED,
  SLEIGH_TRIM,
  SLEIGH_YAW_OFFSET,
  STEER_SPEED,
  SWEET_SPOT_MAX,
  SWEET_SPOT_MIN,
  WEAK_BOOST_GAIN,
} from './config';
import { consumeAction, type InputState } from './input';
import type { RunState } from './state';

export type NeedleZone = 'weak' | 'perfect' | 'overheat';

export interface SleighObject {
  /** Root node added to the scene by main.ts. */
  readonly group: THREE.Group;
  /** Lateral offset, -LANE_HALF_WIDTH..LANE_HALF_WIDTH. */
  position: number;
  speed: number;
  /** 0..1 */
  needle: number;
  /** Radians, derived from steer. */
  bank: number;
  /** Seconds remaining before the next ACTION is honored. */
  cooldown: number;
}

/**
 * Builds sleigh state around an existing group. Tests may pass a plain
 * `new THREE.Group()` (or any object with a `rotation.z`) without a scene.
 */
export function createSleighState(group: THREE.Group): SleighObject {
  return {
    group,
    position: 0,
    speed: SLEIGH_BASE_SPEED,
    needle: 0,
    bank: 0,
    cooldown: 0,
  };
}

/** Pure partition of 0..1: weak below the sweet spot, overheat above it. */
export function classifyNeedle(needle: number): NeedleZone {
  if (needle < SWEET_SPOT_MIN) return 'weak';
  if (needle <= SWEET_SPOT_MAX) return 'perfect';
  return 'overheat';
}

const SPEED_CEILING = SLEIGH_MAX_SPEED + BOOST_OVERSHOOT;

function clampSpeed(speed: number): number {
  return Math.max(SLEIGH_MIN_SPEED, Math.min(SPEED_CEILING, speed));
}

export function update(dt: number, runState: RunState, input: InputState, sleigh: SleighObject): void {
  if (runState.phase !== 'racing') return;

  // Speed: accelerate toward max, or decay overshoot back toward max.
  let speed = sleigh.speed;
  // Queued pickup boost refill: consumed once, clamped like any other speed gain.
  if (runState.boostRefillPending !== 0) {
    speed = clampSpeed(speed + runState.boostRefillPending);
    runState.boostRefillPending = 0;
  }
  // Queued drone speed loss: consumed once, floored at SLEIGH_MIN_SPEED.
  if (runState.speedLossPending !== 0) {
    speed = clampSpeed(speed - runState.speedLossPending);
    runState.speedLossPending = 0;
  }
  if (speed < SLEIGH_MAX_SPEED) {
    speed = Math.min(speed + SLEIGH_ACCELERATION * dt, SLEIGH_MAX_SPEED);
  } else if (speed > SLEIGH_MAX_SPEED) {
    speed = Math.max(speed - BOOST_DECAY_RATE * dt, SLEIGH_MAX_SPEED);
  }

  // Lateral movement and bank.
  const steer = input.steer;
  const lateral = sleigh.position + steer * STEER_SPEED * runState.iceSteerFactor * dt;
  sleigh.position = Math.max(-LANE_HALF_WIDTH, Math.min(LANE_HALF_WIDTH, lateral));
  runState.laneOffset = sleigh.position;
  sleigh.bank = steer * SLEIGH_MAX_BANK;
  sleigh.group.rotation.z = sleigh.bank;

  // Needle sweep (modulo 1) and cooldown tick.
  sleigh.needle = (sleigh.needle + NEEDLE_SWEEP_RATE * dt) % 1;
  sleigh.cooldown = Math.max(0, sleigh.cooldown - dt);

  // ACTION edge. Always consumed while racing so presses during cooldown are
  // dropped. `input.action` is also honored so callers can drive update()
  // without the DOM-backed latch.
  const pressed = consumeAction() || input.action;
  if (pressed && sleigh.cooldown === 0) {
    const zone = classifyNeedle(sleigh.needle);
    if (zone === 'perfect') {
      speed += PERFECT_BOOST_GAIN;
      runState.perfectBoostRemaining = PERFECT_BOOST_BONUS_DURATION;
      runState.perfectCount += 1;
      runState.lastEvent = 'perfect';
    } else if (zone === 'weak') {
      speed += WEAK_BOOST_GAIN;
      runState.weakCount += 1;
    } else {
      speed -= OVERHEAT_SPEED_LOSS;
      runState.coal += OVERHEAT_COAL_PENALTY;
      runState.overheatCount += 1;
      runState.lastEvent = 'overheat';
    }
    sleigh.needle = 0;
    sleigh.cooldown = BOOST_COOLDOWN;
  }

  speed = clampSpeed(speed);
  sleigh.speed = speed;

  // Perfect-boost bonus: extra speed that fades out linearly. It adds to distance and scroll (via
  // runState.speedBonus) but not to sleigh.speed / runState.speed, so the normal speed model is untouched.
  runState.perfectBoostRemaining = Math.max(0, runState.perfectBoostRemaining - dt);
  const bonus = PERFECT_BOOST_BONUS_SPEED * (runState.perfectBoostRemaining / PERFECT_BOOST_BONUS_DURATION);
  runState.speedBonus = bonus;

  runState.speed = speed;
  runState.needle = sleigh.needle;
  runState.distanceTraveled += (speed + bonus) * dt;
}

// --- Sleigh_Loader ---------------------------------------------------------

export type Axis = 'x' | 'y' | 'z';

export interface NormalizeOptions {
  length: number;
  axis: Axis;
  yaw: number;
}

export interface SleighMaterials {
  gold: THREE.MeshStandardMaterial;
  red: THREE.MeshStandardMaterial;
  lantern: THREE.MeshStandardMaterial;
  cyan: THREE.MeshStandardMaterial;
}

/** Resolves a public-folder asset path against the site base (Req 12.2). */
export function assetUrl(
  path: string,
  base: string = (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/',
): string {
  if (!base.endsWith('/')) base += '/';
  return base + path.replace(/^\/+/, '');
}

/**
 * Normalizes `model` in place: uniform scale so its extent along `axis` is
 * `length`, X/Z center at the origin, minimum Y at 0, then yaw about Y.
 * The yaw is applied before the center/ground step so the result stays
 * centered and grounded. Any prior transform on `model` is overwritten.
 */
export function normalizeModel(model: THREE.Object3D, opts: Partial<NormalizeOptions> = {}): THREE.Object3D {
  const { length = SLEIGH_LENGTH, axis = SLEIGH_FORWARD_AXIS, yaw = SLEIGH_YAW_OFFSET } = opts;
  model.position.set(0, 0, 0);
  model.rotation.set(0, 0, 0);
  model.scale.set(1, 1, 1);
  model.updateMatrixWorld(true);

  const size = new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3());
  const extent = size[axis];
  if (extent > 0) model.scale.setScalar(length / extent);
  model.rotation.y = yaw;
  model.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(model);
  const center = box.getCenter(new THREE.Vector3());
  model.position.set(-center.x, -box.min.y, -center.z);
  model.updateMatrixWorld(true);
  return model;
}

/** Creates the shared materials: gold (runners, strips), red (body), emissive gold lanterns, emissive cyan strips. */
export function createSleighMaterials(): SleighMaterials {
  return {
    gold: new THREE.MeshStandardMaterial({ color: COLOR_GOLD, ...SLEIGH_MATERIAL.gold }),
    red: new THREE.MeshStandardMaterial({ color: COLOR_RED, ...SLEIGH_MATERIAL.red }),
    lantern: new THREE.MeshStandardMaterial({ ...SLEIGH_TRIM.lanternMaterial }),
    cyan: new THREE.MeshStandardMaterial({ ...SLEIGH_TRIM.cyanMaterial }),
  };
}

/** The loaded model is the body: every mesh gets the shared red material. */
export function assignMaterials(root: THREE.Object3D, materials: SleighMaterials): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh) mesh.material = materials.red;
  });
}

// Shared trim geometries, built once at module load (sizes derive from config).
const TRIM_GEOMETRY = {
  runner: new THREE.BoxGeometry(
    SLEIGH_LENGTH * SLEIGH_TRIM.runner.width,
    SLEIGH_LENGTH * SLEIGH_TRIM.runner.height,
    SLEIGH_LENGTH * SLEIGH_TRIM.runner.length,
  ),
  sideStrip: new THREE.BoxGeometry(
    SLEIGH_LENGTH * SLEIGH_TRIM.sideStrip.thickness,
    SLEIGH_LENGTH * SLEIGH_TRIM.sideStrip.height,
    SLEIGH_LENGTH * SLEIGH_TRIM.sideStrip.length,
  ),
  lantern: new THREE.SphereGeometry(
    SLEIGH_LENGTH * SLEIGH_TRIM.lantern.radius,
    SLEIGH_TRIM.lantern.segments,
    SLEIGH_TRIM.lantern.segments,
  ),
  cyanStrip: new THREE.BoxGeometry(
    SLEIGH_LENGTH * SLEIGH_TRIM.cyanStrip.thickness,
    SLEIGH_LENGTH * SLEIGH_TRIM.cyanStrip.height,
    SLEIGH_LENGTH * SLEIGH_TRIM.cyanStrip.length,
  ),
};

/**
 * Builds the trim group: 2 gold runner rails, 2 gold side strips, 2 emissive
 * gold lanterns (front, +Z) and 2 emissive cyan side strips. `bounds` is the
 * normalized body's bounding box, measured after normalization, so placement
 * adapts to whatever mesh was loaded (GLB or fallback box). Built once; no
 * per-frame work.
 */
export function buildSleighTrim(materials: SleighMaterials, bounds: THREE.Box3): THREE.Group {
  const trim = new THREE.Group();
  trim.name = 'sleigh-trim';
  const halfWidth = (bounds.max.x - bounds.min.x) / 2;
  const centerX = (bounds.max.x + bounds.min.x) / 2;
  const centerZ = (bounds.max.z + bounds.min.z) / 2;
  const height = bounds.max.y - bounds.min.y;
  const at = (yFrac: number): number => bounds.min.y + height * yFrac;
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, name: string, x: number, y: number, z: number): void => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = name;
    mesh.position.set(x, y, z);
    trim.add(mesh);
  };
  const { runner, sideStrip, lantern, cyanStrip } = SLEIGH_TRIM;
  for (const side of [-1, 1]) {
    add(TRIM_GEOMETRY.runner, materials.gold, 'trim-runner',
      centerX + side * halfWidth * runner.xFrac, bounds.min.y + (SLEIGH_LENGTH * runner.height) / 2, centerZ);
    add(TRIM_GEOMETRY.sideStrip, materials.gold, 'trim-strip',
      centerX + side * halfWidth, at(sideStrip.yFrac), centerZ);
    add(TRIM_GEOMETRY.lantern, materials.lantern, 'trim-lantern',
      centerX + side * halfWidth * lantern.xFrac, at(lantern.yFrac), bounds.max.z);
    add(TRIM_GEOMETRY.cyanStrip, materials.cyan, 'trim-cyan',
      centerX + side * halfWidth, at(cyanStrip.yFrac), centerZ);
  }
  return trim;
}
/** Procedural box sleigh (body + two runners) of normalized length. */
export function buildFallbackSleigh(materials: SleighMaterials, length: number = SLEIGH_LENGTH): THREE.Group {
  const model = new THREE.Group();
  const f = FALLBACK_SLEIGH;
  const body = new THREE.Mesh(new THREE.BoxGeometry(length * f.bodyWidth, length * f.bodyHeight, length), materials.red);
  body.name = 'body';
  body.position.y = length * f.bodyY;
  const runnerGeo = new THREE.BoxGeometry(length * f.runnerWidth, length * f.runnerHeight, length);
  for (const side of [-1, 1]) {
    const runner = new THREE.Mesh(runnerGeo, materials.gold);
    runner.name = 'runner';
    runner.position.set(side * length * f.runnerX, length * f.runnerY, 0);
    model.add(runner);
  }
  model.add(body);
  // Built along Z already; normalize with yaw 0 so the box is centered and grounded.
  return normalizeModel(model, { length, axis: 'z', yaw: 0 }) as THREE.Group;
}

/** Loads and normalizes the sleigh model; falls back to boxes with one warning. */
export async function loadSleighModel(
  materials: SleighMaterials,
  loader: { loadAsync(url: string): Promise<{ scene: THREE.Object3D }> } = new GLTFLoader(),
): Promise<THREE.Object3D> {
  try {
    const gltf = await loader.loadAsync(assetUrl('assets/sleigh.glb'));
    const model = gltf.scene;
    assignMaterials(model, materials);
    return normalizeModel(model);
  } catch (err) {
    console.warn('Sleigh model failed to load; using procedural fallback.', err);
    return buildFallbackSleigh(materials);
  }
}

/** Loads the body into `group`, then adds the trim measured from the normalized body. */
export async function populateSleigh(
  group: THREE.Group,
  materials: SleighMaterials = createSleighMaterials(),
  loader?: Parameters<typeof loadSleighModel>[1],
): Promise<void> {
  const model = await loadSleighModel(materials, loader);
  group.add(model);
  group.add(buildSleighTrim(materials, new THREE.Box3().setFromObject(model)));
}

/** Adds the sleigh group to `scene` and returns its state; body and trim arrive async. */
export function createSleigh(scene: THREE.Scene): SleighObject {
  const group = new THREE.Group();
  group.name = 'sleigh';
  scene.add(group);
  const sleigh = createSleighState(group);
  void populateSleigh(group);
  return sleigh;
}