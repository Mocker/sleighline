// Feature: sleighline-audio-assets, Property 3: fadeToward moves toward the target without overshoot
import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { MUSIC_FADE_SECONDS } from '../../src/config';
import { fadeToward } from '../../src/music';

const unit = fc.double({ min: 0, max: 1, noNaN: true });

describe('Property 3: fadeToward moves toward the target without overshoot', () => {
  /**
   * **Validates: Requirements 4.3**
   */
  it('lands between the current level and the target', () => {
    fc.assert(
      fc.property(unit, unit, fc.double({ min: 1e-6, max: 5, noNaN: true }), (current, target, dt) => {
        const out = fadeToward(current, target, dt);
        expect(out).toBeGreaterThanOrEqual(Math.min(current, target));
        expect(out).toBeLessThanOrEqual(Math.max(current, target));
      }),
      { numRuns: 100 },
    );
  });

  it('reaches the target after the fade time has accumulated', () => {
    fc.assert(
      fc.property(unit, unit, fc.integer({ min: 1, max: 60 }), (current, target, steps) => {
        const dt = (MUSIC_FADE_SECONDS / steps) * 1.000001;
        let level = current;
        for (let i = 0; i < steps; i++) level = fadeToward(level, target, dt);
        expect(level).toBe(target);
      }),
      { numRuns: 100 },
    );
  });
});
