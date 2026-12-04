// Feature: sleighline-audio-assets, Property 5: Music output is zero while muted
import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { updateMusic } from '../../src/music';
import type { Phase } from '../../src/state';
import { makeMusicRig } from '../helpers/audio-fakes';

const frame = fc.tuple(
  fc.constantFrom<Phase>('menu', 'racing', 'done'),
  fc.double({ min: 0, max: 0.1, noNaN: true }),
  fc.boolean(),
);

describe('Property 5: Music output is zero while muted', () => {
  /**
   * **Validates: Requirements 3.3**
   */
  it('leaves every track gain at 0 after any frame processed while muted', () => {
    fc.assert(
      fc.property(fc.array(frame, { minLength: 1, maxLength: 80 }), (frames) => {
        const rig = makeMusicRig();
        for (const [phase, dt, muted] of frames) {
          updateMusic(dt, phase, rig.music, muted);
          if (muted) for (const g of rig.gains) expect(g.gain.value).toBe(0);
        }
      }),
      { numRuns: 100 },
    );
  });
});
