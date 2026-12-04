// Feature: sleighline-core-game-loop, Property 7: Model normalization centers and grounds the model
import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import * as THREE from 'three';
import { normalizeModel } from '../../src/sleigh';

const size = fc.double({ min: 0.1, max: 50, noNaN: true });
const offset = fc.double({ min: -100, max: 100, noNaN: true });

describe('Property 7: Model normalization centers and grounds the model', () => {
  it('**Validates: Requirements 4.3** centers X/Z at 0 and grounds min Y at 0', () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.record({ w: size, h: size, d: size, x: offset, y: offset, z: offset }),
          { minLength: 1, maxLength: 4 },
        ),
        fc.record({ x: offset, y: offset, z: offset }),
        (parts, groupOffset) => {
          const model = new THREE.Group();
          for (const p of parts) {
            const mesh = new THREE.Mesh(new THREE.BoxGeometry(p.w, p.h, p.d));
            mesh.position.set(p.x, p.y, p.z);
            model.add(mesh);
          }
          model.position.set(groupOffset.x, groupOffset.y, groupOffset.z);

          normalizeModel(model);
          model.updateMatrixWorld(true);

          const box = new THREE.Box3().setFromObject(model);
          const center = box.getCenter(new THREE.Vector3());
          expect(Math.abs(center.x)).toBeLessThan(1e-6);
          expect(Math.abs(center.z)).toBeLessThan(1e-6);
          expect(Math.abs(box.min.y)).toBeLessThan(1e-6);
        },
      ),
      { numRuns: 100 },
    );
  });
});
