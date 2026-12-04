// Feature: sleighline-core-game-loop, Property 32: Resize updates renderer size and camera aspect
import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { computeResize } from '../../src/main';

describe('Property 32: Resize updates renderer size and camera aspect', () => {
  /**
   * **Validates: Requirements 10.3**
   */
  it('passes width/height through and sets aspect = width / height', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 10000 }), fc.integer({ min: 1, max: 10000 }), (w, h) => {
        const r = computeResize(w, h);
        expect(r.width).toBe(w);
        expect(r.height).toBe(h);
        expect(r.aspect).toBe(w / h);
        expect(Number.isFinite(r.aspect)).toBe(true);
      }),
      { numRuns: 100 },
    );
  });

  it('guards zero/invalid dimensions so aspect is finite and positive', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 10000 }),
        fc.constantFrom(0, -5, NaN, Infinity),
        (w, h) => {
          const r = computeResize(w, h);
          expect(Number.isFinite(r.aspect)).toBe(true);
          expect(r.aspect).toBeGreaterThan(0);
          expect(r.height).toBeGreaterThanOrEqual(1);
          expect(r.aspect).toBe(r.width / r.height);
        },
      ),
      { numRuns: 100 },
    );
  });
});
