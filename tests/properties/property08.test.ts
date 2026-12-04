// Feature: sleighline-core-game-loop, Property 8: Every mesh gets exactly one of two shared materials
import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import * as THREE from 'three';
import { assignMaterials, buildSleighTrim, createSleighMaterials } from '../../src/sleigh';

const nameArb = fc.oneof(fc.string({ maxLength: 8 }), fc.constantFrom('body', 'trim', 'runner', 'gold', ''));

function meshesOf(root: THREE.Object3D): THREE.Mesh[] {
  const out: THREE.Mesh[] = [];
  root.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) out.push(o as THREE.Mesh);
  });
  return out;
}

describe('Property 8: shared materials', () => {
  /** **Validates: Requirements 4.5, 4.6** */
  it('gives every loaded mesh the shared red material, and the whole sleigh a small fixed set of shared materials', () => {
    fc.assert(
      fc.property(
        fc.array(fc.record({ name: nameArb, nested: fc.boolean() }), { minLength: 1, maxLength: 20 }),
        fc.integer({ min: 1, max: 4 }),
        (specs, builds) => {
          const root = new THREE.Group();
          const nestedParent = new THREE.Group();
          root.add(nestedParent);
          for (const { name, nested } of specs) {
            const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial());
            mesh.name = name;
            (nested ? nestedParent : root).add(mesh);
          }
          const materials = createSleighMaterials();
          assignMaterials(root, materials);
          for (const mesh of meshesOf(root)) expect(mesh.material).toBe(materials.red);

          // Several trim builds from one materials object reuse the same instances.
          const bounds = new THREE.Box3(new THREE.Vector3(-1, 0, -2), new THREE.Vector3(1, 1, 2));
          const group = new THREE.Group();
          group.add(root);
          for (let i = 0; i < builds; i++) group.add(buildSleighTrim(materials, bounds));

          const allowed = new Set<unknown>(Object.values(materials));
          const used = new Set<unknown>();
          for (const mesh of meshesOf(group)) {
            expect(allowed.has(mesh.material)).toBe(true);
            used.add(mesh.material);
          }
          expect(used.size).toBeLessThanOrEqual(4);
          expect(used.size).toBe(4);
        },
      ),
      { numRuns: 100 },
    );
  });
});
