// Feature: sleighline-core-game-loop, Property 6: Model normalization fixes forward-axis length
// **Validates: Requirements 4.2**
import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import * as THREE from 'three';
import { normalizeModel } from '../../src/sleigh';
import { SLEIGH_LENGTH, SLEIGH_FORWARD_AXIS, SLEIGH_YAW_OFFSET } from '../../src/config';

const dim = fc.double({ min: 0.1, max: 50, noNaN: true });
const coord = fc.double({ min: -100, max: 100, noNaN: true });

const boxSpec = fc.record({ w: dim, h: dim, d: dim, x: coord, y: coord, z: coord });

function buildModel(specs: Array<{ w: number; h: number; d: number; x: number; y: number; z: number }>, grouped: boolean): THREE.Object3D {
  const meshes = specs.map((s) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(s.w, s.h, s.d));
    m.position.set(s.x, s.y, s.z);
    return m;
  });
  if (!grouped && meshes.length === 1) return meshes[0];
  const g = new THREE.Group();
  meshes.forEach((m) => g.add(m));
  return g;
}

describe('Property 6: Model normalization fixes forward-axis length', () => {
  it('forward-axis extent equals SLEIGH_LENGTH after normalization (with yaw applied)', () => {
    fc.assert(
      fc.property(fc.array(boxSpec, { minLength: 1, maxLength: 4 }), fc.boolean(), (specs, grouped) => {
        const model = buildModel(specs, grouped);
        normalizeModel(model);
        const size = new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3());
        // The yaw (-90 deg about Y) maps the model's forward axis (+X) onto track +Z.
        // For a general yaw the source axis lands on world Z when |yaw| is 90 deg.
        const measured = SLEIGH_FORWARD_AXIS === 'x' && Math.abs(Math.abs(SLEIGH_YAW_OFFSET) - Math.PI / 2) < 1e-9 ? size.z : size[SLEIGH_FORWARD_AXIS];
        expect(measured).toBeCloseTo(SLEIGH_LENGTH, 4);
      }),
      { numRuns: 100 },
    );
  });
});
