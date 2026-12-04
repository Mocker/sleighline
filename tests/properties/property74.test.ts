// Feature: sleighline-audio-assets, Property 1: Every valid phase maps to exactly one track
import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { musicTargetFor } from '../../src/music';
import type { Phase } from '../../src/state';

const phase = fc.constantFrom<Phase>('menu', 'racing', 'done');

describe('Property 1: Every valid phase maps to exactly one track', () => {
  /**
   * **Validates: Requirements 2.1, 2.2, 2.3, 2.8**
   */
  it('maps valid phases to a track, with equal tracks only for equal phases', () => {
    fc.assert(
      fc.property(phase, phase, (a, b) => {
        const ta = musicTargetFor(a);
        const tb = musicTargetFor(b);
        expect(ta).not.toBeNull();
        expect(tb).not.toBeNull();
        expect(ta === tb).toBe(a === b);
      }),
      { numRuns: 100 },
    );
  });

  it('returns null for any value that is not a valid phase', () => {
    fc.assert(
      fc.property(
        fc.string().filter((s) => s !== 'menu' && s !== 'racing' && s !== 'done'),
        (s) => {
          expect(musicTargetFor(s as Phase)).toBeNull();
        },
      ),
      { numRuns: 100 },
    );
  });
});
