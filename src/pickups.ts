// Chimneys, bells, candy canes: seeded placement, primitive-geometry markers,
// and run reset. Markers are preallocated in createPickups and shared
// geometry/materials are reused; nothing is allocated per frame.
import * as THREE from 'three';
import {
  CHIMNEY_HEIGHT, CHIMNEY_SEED, CHIMNEY_SIDE_GAP, CHIMNEY_SPACING, CHIMNEY_WIDTH, COLOR_GOLD, COLOR_RED,
  DELIVERY_LATERAL_THRESHOLD, DELIVERY_WINDOW_HALF_LENGTH, LANE_HALF_WIDTH, MULTIPLIER_MAX, PICKUP_BOOST_REFILL,
  PICKUP_COLLECT_RADIUS, PICKUP_HEIGHT, PICKUP_SEED, PICKUP_SPACING, PICKUP_SPACING_JITTER, PICKUP_VISIBLE_AHEAD,
  PICKUP_VISIBLE_BEHIND, PRESENT_FALL_DURATION, PRESENT_LAND_HEIGHT, PRESENT_SIZE, PRESENT_START_HEIGHT,
  PROP_SPRITE_HEIGHT, ROAD_WIDTH, RUN_DURATION, SCORE_BELL, SCORE_CANDY_CANE, SCORE_DELIVERY, SLEIGH_MAX_SPEED,
} from './config';
import { setEventIfHigherPriority, type RunState } from './state';
import { burst, clearParticles, createParticles, updateParticles, type ParticlesState } from './particles';
import { makeSprite } from './props';
import { createSeededRng } from './track';

const COLOR_BRICK = 0x6b2a2a;
const COLOR_WHITE = 0xffffff;
const SPACING_JITTER = PICKUP_SPACING_JITTER;

export interface Chimney {
  trackDistance: number;
  side: -1 | 1;
  delivered: boolean;
  marker: THREE.Object3D;
}

export interface Pickup {
  trackDistance: number;
  lane: number;
  kind: 'bell' | 'candyCane';
  collected: boolean;
  marker: THREE.Object3D;
}

export interface PickupsState {
  chimneys: Chimney[];
  pickups: Pickup[];
  presentFall: { active: boolean; elapsed: number; chimney: Chimney | null; startX: number };
  /** Single reusable present marker for the fall animation. */
  present: THREE.Object3D;
  /** Burst emitted where a present lands on a chimney. */
  particles: ParticlesState;
}

/** Entities cover the longest possible run: full duration at max speed. */
function entityCount(spacing: number): number {
  return Math.ceil((RUN_DURATION * SLEIGH_MAX_SPEED) / spacing);
}

/** Position `index` along the track: one slot per spacing, jittered inside its slot. */
function slotDistance(index: number, spacing: number, rng: () => number): number {
  return (index + 1) * spacing + (rng() * 2 - 1) * SPACING_JITTER * spacing;
}

export function createPickups(scene: THREE.Scene): PickupsState {
  const brickMat = new THREE.MeshBasicMaterial({ color: COLOR_BRICK });
  const goldMat = new THREE.MeshBasicMaterial({ color: COLOR_GOLD });
  const redMat = new THREE.MeshBasicMaterial({ color: COLOR_RED });
  const whiteMat = new THREE.MeshBasicMaterial({ color: COLOR_WHITE });

  const chimneyGeo = new THREE.BoxGeometry(CHIMNEY_WIDTH, CHIMNEY_HEIGHT, CHIMNEY_WIDTH);
  const chimneyCapGeo = new THREE.BoxGeometry(CHIMNEY_WIDTH * 1.3, 0.3, CHIMNEY_WIDTH * 1.3);
  const bellGeo = new THREE.ConeGeometry(0.5, 0.8, 12);
  const caneStemGeo = new THREE.CylinderGeometry(0.12, 0.12, 1, 8);
  const caneHookGeo = new THREE.TorusGeometry(0.25, 0.12, 6, 10, Math.PI);
  const presentGeo = new THREE.BoxGeometry(PRESENT_SIZE, PRESENT_SIZE, PRESENT_SIZE);

  const chimneys: Chimney[] = [];
  const chimneyRng = createSeededRng(CHIMNEY_SEED);
  const chimneyCount = entityCount(CHIMNEY_SPACING);
  for (let i = 0; i < chimneyCount; i++) {
    const trackDistance = slotDistance(i, CHIMNEY_SPACING, chimneyRng);
    const side: -1 | 1 = chimneyRng() < 0.5 ? -1 : 1;
    const fallback = new THREE.Group();
    const body = new THREE.Mesh(chimneyGeo, brickMat);
    body.position.y = CHIMNEY_HEIGHT / 2;
    const cap = new THREE.Mesh(chimneyCapGeo, goldMat);
    cap.position.y = CHIMNEY_HEIGHT + 0.15;
    fallback.add(body, cap);
    const marker = makeSprite('chimney', PROP_SPRITE_HEIGHT.chimney, fallback, true);
    // Logic lives in steer space (+ = player's right). The chase camera mirrors X, so markers use world X = -steer X.
    marker.position.set(-side * (ROAD_WIDTH / 2 + CHIMNEY_SIDE_GAP), 0, trackDistance);
    scene.add(marker);
    chimneys.push({ trackDistance, side, delivered: false, marker });
  }

  const pickups: Pickup[] = [];
  const pickupRng = createSeededRng(PICKUP_SEED);
  const pickupCount = entityCount(PICKUP_SPACING);
  for (let i = 0; i < pickupCount; i++) {
    const trackDistance = slotDistance(i, PICKUP_SPACING, pickupRng);
    const lane = (pickupRng() * 2 - 1) * LANE_HALF_WIDTH;
    const kind: 'bell' | 'candyCane' = pickupRng() < 0.5 ? 'bell' : 'candyCane';
    const fallback = new THREE.Group();
    if (kind === 'bell') {
      fallback.add(new THREE.Mesh(bellGeo, goldMat));
    } else {
      const stem = new THREE.Mesh(caneStemGeo, redMat);
      const hook = new THREE.Mesh(caneHookGeo, whiteMat);
      hook.position.y = 0.5;
      fallback.add(stem, hook);
    }
    const marker = kind === 'bell'
      ? makeSprite('bell', PROP_SPRITE_HEIGHT.bell, fallback)
      : makeSprite('candycane', PROP_SPRITE_HEIGHT.candycane, fallback);
    marker.position.set(-lane, PICKUP_HEIGHT, trackDistance);
    scene.add(marker);
    pickups.push({ trackDistance, lane, kind, collected: false, marker });
  }

  const present = new THREE.Mesh(presentGeo, goldMat);
  present.visible = false;
  scene.add(present);

  const particles = createParticles(scene);

  // Nothing is shown until the run starts (update shows entities near the sleigh while racing).
  for (const c of chimneys) c.marker.visible = false;
  for (const p of pickups) p.marker.visible = false;

  return { chimneys, pickups, presentFall: { active: false, elapsed: 0, chimney: null, startX: 0 }, present, particles };
}

/** Hides every pickup/chimney marker and the present; used while in the menu. */
function hideAll(state: PickupsState): void {
  for (let i = 0; i < state.chimneys.length; i++) state.chimneys[i].marker.visible = false;
  for (let i = 0; i < state.pickups.length; i++) state.pickups[i].marker.visible = false;
  state.present.visible = false;
  state.presentFall.active = false;
  state.presentFall.chimney = null;
  clearParticles(state.particles);
}

/** Restores every entity and the run's pickup/delivery fields to their initial state. */
export function resetPickups(state: PickupsState, runState: RunState): void {
  for (let i = 0; i < state.chimneys.length; i++) {
    state.chimneys[i].delivered = false;
    state.chimneys[i].marker.visible = true;
  }
  for (let i = 0; i < state.pickups.length; i++) {
    state.pickups[i].collected = false;
    state.pickups[i].marker.visible = true;
  }
  state.presentFall.active = false;
  state.presentFall.elapsed = 0;
  state.presentFall.chimney = null;
  state.present.visible = false;
  clearParticles(state.particles);
  state.particles.lastDist = 0;

  runState.multiplier = 1;
  runState.maxMultiplierReached = 1;
  runState.deliveryPickupScore = 0;
  runState.deliveryCount = 0;
}

/** Index of the undelivered chimney in the delivery window nearest the sleigh longitudinally, or -1. */
function nearestWindowChimney(trackDistance: number, laneOffset: number, chimneys: readonly Chimney[]): number {
  let best = -1;
  let bestDist = Infinity;
  for (let i = 0; i < chimneys.length; i++) {
    const c = chimneys[i];
    if (c.delivered) continue;
    const d = Math.abs(c.trackDistance - trackDistance);
    if (d > DELIVERY_WINDOW_HALF_LENGTH) continue;
    if (c.side * laneOffset < DELIVERY_LATERAL_THRESHOLD) continue;
    if (d < bestDist) {
      bestDist = d;
      best = i;
    }
  }
  return best;
}

function inView(z: number): boolean {
  return z >= -PICKUP_VISIBLE_BEHIND && z <= PICKUP_VISIBLE_AHEAD;
}

export function update(dt: number, runState: RunState, state: PickupsState): void {
  if (runState.phase === 'menu') {
    hideAll(state);
    return;
  }
  if (runState.phase !== 'racing') return;

  const dist = runState.distanceTraveled;
  const lane = runState.laneOffset;
  const fall = state.presentFall;
  updateParticles(dt, runState, state.particles);

  // (a) Automatic delivery: the nearest undelivered chimney in the window on the sleigh's side of the road.
  if (!fall.active) {
    const idx = nearestWindowChimney(dist, lane, state.chimneys);
    if (idx >= 0) {
      state.chimneys[idx].delivered = true;
      runState.deliveryPickupScore += SCORE_DELIVERY * runState.multiplier;
      runState.deliveryCount += 1;
      setEventIfHigherPriority(runState, 'delivery');
      fall.active = true;
      fall.elapsed = 0;
      fall.chimney = state.chimneys[idx];
      fall.startX = -lane; // world X (the sleigh is drawn at -laneOffset)
    }
  }

  // (b) Advance the present-fall animation (reuses one marker).
  if (fall.active && fall.chimney !== null) {
    fall.elapsed += dt;
    const p = Math.min(1, fall.elapsed / PRESENT_FALL_DURATION);
    const c = fall.chimney;
    state.present.visible = true;
    state.present.position.set(
      fall.startX + (c.marker.position.x - fall.startX) * p,
      PRESENT_START_HEIGHT + (PRESENT_LAND_HEIGHT - PRESENT_START_HEIGHT) * p * p,
      (c.trackDistance - dist) * p,
    );
    if (p >= 1) {
      burst(state.particles, state.present.position.x, state.present.position.y, state.present.position.z);
      fall.active = false;
      fall.chimney = null;
      state.present.visible = false;
    }
  }

  // (c) Pickup collection (planar radius check) and marker placement.
  const r2 = PICKUP_COLLECT_RADIUS * PICKUP_COLLECT_RADIUS;
  for (let i = 0; i < state.pickups.length; i++) {
    const pk = state.pickups[i];
    if (pk.collected) continue;
    const dz = pk.trackDistance - dist;
    const dx = pk.lane - lane;
    if (dx * dx + dz * dz <= r2) {
      pk.collected = true;
      pk.marker.visible = false;
      const base = pk.kind === 'bell' ? SCORE_BELL : SCORE_CANDY_CANE;
      runState.deliveryPickupScore += base * runState.multiplier;
      runState.multiplier = Math.min(MULTIPLIER_MAX, runState.multiplier + 1);
      if (runState.multiplier > runState.maxMultiplierReached) runState.maxMultiplierReached = runState.multiplier;
      runState.boostRefillPending += PICKUP_BOOST_REFILL;
      setEventIfHigherPriority(runState, 'pickup');
      continue;
    }
    const visible = inView(dz);
    pk.marker.visible = visible;
    if (visible) pk.marker.position.set(-pk.lane, PICKUP_HEIGHT, dz);
  }

  // Chimney markers scroll with the track and hide outside view.
  for (let i = 0; i < state.chimneys.length; i++) {
    const c = state.chimneys[i];
    const z = c.trackDistance - dist;
    const visible = inView(z);
    c.marker.visible = visible;
    if (visible) c.marker.position.z = z;
  }
}
