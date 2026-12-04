// Feature: sleighline-core-game-loop, Property 1: Action is a one-frame edge from either source
// **Validates: Requirements 3.1, 3.7, 3.8**

import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { createActionLatch } from '../../src/input';

type Source = 'space' | 'button';

// One simulated frame: the presses that arrive from either source before the
// frame's read. An empty list models frames where a key is merely held (or
// nothing happens): holding produces no new press() calls.
const frameArb = fc.array(fc.constantFrom<Source>('space', 'button'), { maxLength: 4 });

describe('Property 1: Action is a one-frame edge from either source', () => {
  it('action reads true on exactly the first read after a press, false on every other read', () => {
    fc.assert(
      fc.property(fc.array(frameArb, { minLength: 1, maxLength: 60 }), (frames) => {
        const latch = createActionLatch();
        for (const presses of frames) {
          for (const _source of presses) latch.press();
          // peek does not clear; consume reads and clears.
          expect(latch.peek()).toBe(presses.length > 0);
          expect(latch.consume()).toBe(presses.length > 0);
          // Immediately after the read, the edge is gone.
          expect(latch.peek()).toBe(false);
          expect(latch.consume()).toBe(false);
        }
      }),
      { numRuns: 200 },
    );
  });

  it('a press held across N frames yields exactly one true read', () => {
    fc.assert(
      fc.property(
        fc.constantFrom<Source>('space', 'button'),
        fc.integer({ min: 0, max: 10 }),
        fc.integer({ min: 1, max: 30 }),
        (_source, idleBefore, heldFrames) => {
          const latch = createActionLatch();
          const reads: boolean[] = [];
          for (let i = 0; i < idleBefore; i++) reads.push(latch.consume());
          latch.press(); // keydown / pointerdown happens once
          for (let i = 0; i < heldFrames; i++) reads.push(latch.consume()); // key stays down
          expect(reads.filter(Boolean).length).toBe(1);
          expect(reads[idleBefore]).toBe(true);
        },
      ),
      { numRuns: 200 },
    );
  });

  it('reset clears a pending press', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 5 }), (n) => {
        const latch = createActionLatch();
        for (let i = 0; i < n; i++) latch.press();
        latch.reset();
        expect(latch.consume()).toBe(false);
      }),
      { numRuns: 100 },
    );
  });
});
