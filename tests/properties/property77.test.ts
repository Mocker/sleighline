// Feature: sleighline-audio-assets, Property 4: The sting plays at most once per run end
import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { updateMusic } from '../../src/music';
import type { Phase } from '../../src/state';
import { makeMusicRig } from '../helpers/audio-fakes';

const frame = fc.tuple(fc.constantFrom<Phase>('menu', 'racing', 'done'), fc.double({ min: 0, max: 0.1, noNaN: true }));

describe('Property 4: The sting plays at most once per run end', () => {
  /**
   * **Validates: Requirements 2.3, 2.4**
   */
  it('starts the sting once for each transition into done, and never otherwise', () => {
    fc.assert(
      fc.property(fc.array(frame, { minLength: 1, maxLength: 80 }), (frames) => {
        const rig = makeMusicRig();
        let expected = 0;
        let previous: Phase | null = null;
        for (const [phase, dt] of frames) {
          if (phase === 'done' && previous !== 'done') expected++;
          previous = phase;
          updateMusic(dt, phase, rig.music, false);
        }
        expect(rig.elements[2].playCalls).toBe(expected);
      }),
      { numRuns: 100 },
    );
  });
});
