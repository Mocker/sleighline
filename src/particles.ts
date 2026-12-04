// Delivery particle burst: one preallocated THREE.Points pool, recycled round-robin.
// Nothing is allocated after createParticles. Particles live in world space and are scrolled back with the
// track (the world moves toward the sleigh), so a burst stays on its chimney as the sleigh drives past.
import * as THREE from 'three';
import {
  PARTICLE_BURST_SIZE, PARTICLE_COLORS, PARTICLE_COUNT, PARTICLE_GRAVITY, PARTICLE_LIFE, PARTICLE_SIZE,
  PARTICLE_SPEED,
} from './config';
import type { RunState } from './state';

const DEAD_Y = -1000;

export interface ParticlesState {
  readonly points: THREE.Points;
  readonly positions: Float32Array;
  readonly colors: Float32Array;
  readonly vx: Float32Array;
  readonly vy: Float32Array;
  readonly vz: Float32Array;
  readonly life: Float32Array;
  readonly palette: Float32Array; // rgb triples
  cursor: number;
  active: number;
  lastDist: number;
}

export function createParticles(scene: THREE.Scene): ParticlesState {
  const n = PARTICLE_COUNT;
  const positions = new Float32Array(n * 3);
  const colors = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) positions[i * 3 + 1] = DEAD_Y;

  const palette = new Float32Array(PARTICLE_COLORS.length * 3);
  const c = new THREE.Color();
  PARTICLE_COLORS.forEach((hex, i) => {
    c.setHex(hex);
    palette[i * 3] = c.r;
    palette[i * 3 + 1] = c.g;
    palette[i * 3 + 2] = c.b;
  });

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const mat = new THREE.PointsMaterial({
    size: PARTICLE_SIZE, vertexColors: true, transparent: true, opacity: 0.95, depthWrite: false, sizeAttenuation: true,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false; // positions change every frame; the initial bounds are meaningless
  scene.add(points);

  return {
    points, positions, colors, palette,
    vx: new Float32Array(n), vy: new Float32Array(n), vz: new Float32Array(n), life: new Float32Array(n),
    cursor: 0, active: 0, lastDist: 0,
  };
}

/** Emits PARTICLE_BURST_SIZE particles at a world position, spraying up and outward. */
export function burst(state: ParticlesState, x: number, y: number, z: number): void {
  const n = PARTICLE_COUNT;
  const colorCount = state.palette.length / 3;
  for (let k = 0; k < PARTICLE_BURST_SIZE; k++) {
    const i = state.cursor;
    state.cursor = (state.cursor + 1) % n;
    const angle = Math.random() * Math.PI * 2;
    const spread = Math.random();
    state.positions[i * 3] = x;
    state.positions[i * 3 + 1] = y;
    state.positions[i * 3 + 2] = z;
    state.vx[i] = Math.cos(angle) * spread * PARTICLE_SPEED;
    state.vz[i] = Math.sin(angle) * spread * PARTICLE_SPEED;
    state.vy[i] = (0.5 + Math.random() * 0.8) * PARTICLE_SPEED;
    state.life[i] = PARTICLE_LIFE * (0.6 + Math.random() * 0.4);
    const p = Math.floor(Math.random() * colorCount) * 3;
    state.colors[i * 3] = state.palette[p];
    state.colors[i * 3 + 1] = state.palette[p + 1];
    state.colors[i * 3 + 2] = state.palette[p + 2];
  }
  state.active = n;
  flag(state, true);
}

function flag(state: ParticlesState, colorsToo: boolean): void {
  const geo = state.points.geometry;
  geo.getAttribute('position').needsUpdate = true;
  if (colorsToo) geo.getAttribute('color').needsUpdate = true;
}

/** Kills every particle (used on run reset and in the menu). */
export function clearParticles(state: ParticlesState): void {
  if (state.active === 0) return;
  for (let i = 0; i < PARTICLE_COUNT; i++) {
    state.life[i] = 0;
    state.positions[i * 3 + 1] = DEAD_Y;
  }
  state.active = 0;
  flag(state, false);
}

/** Advances live particles; `lastDist` tracks distanceTraveled so the burst scrolls with the track. */
export function updateParticles(dt: number, runState: RunState, state: ParticlesState): void {
  const scroll = Math.max(0, runState.distanceTraveled - state.lastDist);
  state.lastDist = runState.distanceTraveled;
  if (state.active === 0) return;

  let alive = 0;
  for (let i = 0; i < PARTICLE_COUNT; i++) {
    if (state.life[i] <= 0) continue;
    state.life[i] -= dt;
    if (state.life[i] <= 0) {
      state.positions[i * 3 + 1] = DEAD_Y;
      continue;
    }
    alive++;
    state.vy[i] -= PARTICLE_GRAVITY * dt;
    state.positions[i * 3] += state.vx[i] * dt;
    state.positions[i * 3 + 1] += state.vy[i] * dt;
    state.positions[i * 3 + 2] += state.vz[i] * dt - scroll;
  }
  state.active = alive;
  flag(state, false);
}
