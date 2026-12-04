import { afterEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { SLEIGH_LENGTH } from '../../src/config';
import { createSleighMaterials, loadSleighModel } from '../../src/sleigh';

function syntheticScene(): THREE.Group {
  const root = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(10, 2, 3), new THREE.MeshBasicMaterial());
  body.name = 'Body_Panel';
  body.position.set(5, 7, 9);
  root.add(body);
  const trim = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial());
  trim.name = 'trim';
  root.add(trim);
  return root;
}

function meshes(root: THREE.Object3D): THREE.Mesh[] {
  const out: THREE.Mesh[] = [];
  root.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) out.push(o as THREE.Mesh);
  });
  return out;
}

function checkNormalized(model: THREE.Object3D): void {
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  // Model is long along SLEIGH_FORWARD_AXIS (x); the yaw offset maps it onto track Z.
  expect(size.z).toBeCloseTo(SLEIGH_LENGTH, 4);
  expect(center.x).toBeCloseTo(0, 4);
  expect(center.z).toBeCloseTo(0, 4);
  expect(box.min.y).toBeCloseTo(0, 4);
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('loadSleighModel', () => {
  it('returns the normalized, material-assigned model on success without warning', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const scene = syntheticScene();
    const loadAsync = vi.fn().mockResolvedValue({ scene });
    const materials = createSleighMaterials();

    const model = await loadSleighModel(materials, { loadAsync });

    expect(loadAsync).toHaveBeenCalledTimes(1);
    expect(String(loadAsync.mock.calls[0][0])).toContain('assets/sleigh.glb');
    expect(model).toBe(scene);
    checkNormalized(model);
    const ms = meshes(model);
    expect(ms.length).toBeGreaterThan(0);
    for (const m of ms) expect(m.material).toBe(materials.red);
    expect(warn).not.toHaveBeenCalled();
  });

  it('returns a normalized fallback sleigh and warns exactly once on failure', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const loadAsync = vi.fn().mockRejectedValue(new Error('network down'));
    const materials = createSleighMaterials();

    const model = await loadSleighModel(materials, { loadAsync });

    expect(warn).toHaveBeenCalledTimes(1);
    const ms = meshes(model);
    expect(ms.length).toBeGreaterThan(0);
    for (const m of ms) expect([materials.gold, materials.red]).toContain(m.material);
    model.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(model);
    expect(box.getSize(new THREE.Vector3()).z).toBeCloseTo(SLEIGH_LENGTH, 4);
    expect(box.min.y).toBeCloseTo(0, 4);
  });
});

