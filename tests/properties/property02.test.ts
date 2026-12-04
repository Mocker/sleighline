// Feature: sleighline-core-game-loop, Property 2: Steer stays within range for any left/right key combination
import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { keysToSteer } from '../../src/input';

describe('Property 2: Steer stays within range for any left/right key combination', () => {
  it('**Validates: Requirements 3.2, 3.3, 3.4** steer is negative for left only, positive for right only, 0 for both', () => {
    fc.assert(
      fc.property(fc.boolean(), fc.boolean(), fc.boolean(), fc.boolean(), (a, left, d, right) => {
        const held = new Set<string>();
        if (a) held.add('KeyA');
        if (left) held.add('ArrowLeft');
        if (d) held.add('KeyD');
        if (right) held.add('ArrowRight');

        const leftHeld = a || left;
        const rightHeld = d || right;
        const steer = keysToSteer(held);

        expect(steer).toBeGreaterThanOrEqual(-1);
        expect(steer).toBeLessThanOrEqual(1);
        if (leftHeld && !rightHeld) expect(steer).toBeLessThan(0);
        else if (rightHeld && !leftHeld) expect(steer).toBeGreaterThan(0);
        else expect(steer).toBe(0);
      }),
      { numRuns: 100 },
    );
  });
});
