import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { SLEIGH_LENGTH, SLEIGH_TRIM } from '../../src/config';
import { buildSleighTrim, createSleighMaterials, populateSleigh } from '../../src/sleigh';

const bounds = new THREE.Box3(new THREE.Vector3(-1, 0, -SLEIGH_LENGTH / 2), new THREE.Vector3(1, 2, SLEIGH_LENGTH / 2));

function named(group: THREE.Object3D, name: string): THREE.Mesh[] {
  return group.children.filter((c) => c.name === name) as THREE.Mesh[];
}

describe('buildSleighTrim', () => {
  it('creates 2 rails, 2 gold strips, 2 lanterns and 2 cyan strips with the right materials', () => {
    const m = createSleighMaterials();
    const trim = buildSleighTrim(m, bounds);
    expect(trim.children).toHaveLength(8);
    expect(named(trim, 'trim-runner')).toHaveLength(2);
    expect(named(trim, 'trim-strip')).toHaveLength(2);
    expect(named(trim, 'trim-lantern')).toHaveLength(2);
    expect(named(trim, 'trim-cyan')).toHaveLength(2);
    for (const r of named(trim, 'trim-runner')) expect(r.material).toBe(m.gold);
    for (const r of named(trim, 'trim-strip')) expect(r.material).toBe(m.gold);
    for (const r of named(trim, 'trim-lantern')) expect(r.material).toBe(m.lantern);
    for (const r of named(trim, 'trim-cyan')) expect(r.material).toBe(m.cyan);
    expect(m.lantern.emissiveIntensity).toBe(SLEIGH_TRIM.lanternMaterial.emissiveIntensity);
    expect(m.cyan.emissiveIntensity).toBe(SLEIGH_TRIM.cyanMaterial.emissiveIntensity);
  });

  it('derives positions and sizes from config and the measured bounds', () => {
    const trim = buildSleighTrim(createSleighMaterials(), bounds);
    const [rail] = named(trim, 'trim-runner');
    expect(Math.abs(rail.position.x)).toBeCloseTo(1 * SLEIGH_TRIM.runner.xFrac, 6);
    const railSize = new THREE.Box3().setFromObject(rail).getSize(new THREE.Vector3());
    expect(railSize.z).toBeCloseTo(SLEIGH_LENGTH * SLEIGH_TRIM.runner.length, 6);
    for (const l of named(trim, 'trim-lantern')) expect(l.position.z).toBeCloseTo(bounds.max.z, 6);
    const [strip] = named(trim, 'trim-strip');
    expect(strip.position.y).toBeCloseTo(2 * SLEIGH_TRIM.sideStrip.yFrac, 6);
    expect(Math.abs(strip.position.x)).toBeCloseTo(1, 6);
  });

  it('shares geometries between sides and across builds', () => {
    const m = createSleighMaterials();
    const a = buildSleighTrim(m, bounds);
    const b = buildSleighTrim(m, bounds);
    const [r1, r2] = named(a, 'trim-runner');
    expect(r1.geometry).toBe(r2.geometry);
    expect(named(b, 'trim-runner')[0].geometry).toBe(r1.geometry);
  });
});

describe('populateSleigh', () => {
  it('adds body and trim to the group for the fallback path too', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const group = new THREE.Group();
    await populateSleigh(group, createSleighMaterials(), { loadAsync: () => Promise.reject(new Error('x')) });
    expect(group.children).toHaveLength(2);
    expect(group.children[1].name).toBe('sleigh-trim');
    vi.restoreAllMocks();
  });
});
