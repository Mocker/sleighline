import { afterEach, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { setPropTextureLoader } from '../../src/props';
import { createPickups, update as updatePickups } from '../../src/pickups';
import { createObstacles, update as updateObstacles } from '../../src/obstacles';
import { burst, createParticles, updateParticles } from '../../src/particles';
import { PARTICLE_COUNT } from '../../src/config';
import { createRunState } from '../../src/state';

const failingLoader = { load: (_u: string, _ok: unknown, _p: undefined, err?: (e: unknown) => void) => err?.(new Error('x')) };
afterEach(() => setPropTextureLoader(null));

describe('menu and racing visibility', () => {
  it('shows no pickups, chimneys or obstacles in the menu, then spawns them once racing', () => {
    setPropTextureLoader(failingLoader as never);
    const scene = new THREE.Scene();
    const pickups = createPickups(scene);
    const obstacles = createObstacles(scene);
    const run = createRunState();

    updatePickups(0.016, run, pickups);
    updateObstacles(0.016, run, obstacles);
    expect([...pickups.chimneys, ...pickups.pickups, ...obstacles.drones, ...obstacles.icePatches].some((e) => e.marker.visible)).toBe(false);

    run.phase = 'racing';
    updatePickups(0.016, run, pickups);
    updateObstacles(0.016, run, obstacles);
    expect([...pickups.chimneys, ...pickups.pickups, ...obstacles.drones, ...obstacles.icePatches].some((e) => e.marker.visible)).toBe(true);

    run.phase = 'menu';
    updatePickups(0.016, run, pickups);
    updateObstacles(0.016, run, obstacles);
    expect([...pickups.chimneys, ...pickups.pickups, ...obstacles.drones, ...obstacles.icePatches].some((e) => e.marker.visible)).toBe(false);
  });
});

describe('automatic delivery', () => {
  it('delivers when the sleigh is near a chimney on its side, with no ACTION press', () => {
    setPropTextureLoader(failingLoader as never);
    const pickups = createPickups(new THREE.Scene());
    const c = pickups.chimneys[0];
    const run = createRunState();
    run.phase = 'racing';
    run.distanceTraveled = c.trackDistance - 5;
    run.laneOffset = c.side * 4;
    updatePickups(0.016, run, pickups);
    expect(c.delivered).toBe(true);
    expect(run.deliveryCount).toBe(1);
    expect(run.lastEvent).toBe('delivery');
  });

  it('does not deliver from the far side of the road', () => {
    setPropTextureLoader(failingLoader as never);
    const pickups = createPickups(new THREE.Scene());
    const c = pickups.chimneys[0];
    const run = createRunState();
    run.phase = 'racing';
    run.distanceTraveled = c.trackDistance - 5;
    run.laneOffset = -c.side * 4;
    updatePickups(0.016, run, pickups);
    expect(c.delivered).toBe(false);
  });
});

describe('particles', () => {
  it('bursts, falls, and dies out', () => {
    const p = createParticles(new THREE.Scene());
    const run = createRunState();
    run.phase = 'racing';
    burst(p, 1, 3, 5);
    expect(p.life.some((l) => l > 0)).toBe(true);
    for (let i = 0; i < 120; i++) updateParticles(0.016, run, p);
    expect(p.active).toBe(0);
    expect(p.life.length).toBe(PARTICLE_COUNT);
  });
});
