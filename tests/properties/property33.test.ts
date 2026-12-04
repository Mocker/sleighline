// Feature: sleighline-core-game-loop, Property 33: Pixel ratio is capped
// **Validates: Requirements 10.4**
import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { PIXEL_RATIO_CAP } from '../../src/config';
import { effectivePixelRatio } from '../../src/main';

const dpr = fc.oneof(
  fc.double({ min: 0.5, max: PIXEL_RATIO_CAP, noNaN: true }),
  fc.double({ min: PIXEL_RATIO_CAP, max: 10, noNaN: true }),
  fc.constantFrom(0.5, 1, 1.25, 1.5, 2, 2.625, 3, 4),
);

describe('Property 33: Pixel ratio is capped', () => {
  it('effective ratio equals min(dpr, PIXEL_RATIO_CAP)', () => {
    fc.assert(
      fc.property(dpr, (value) => {
        expect(effectivePixelRatio(value)).toBe(Math.min(value, PIXEL_RATIO_CAP));
      }),
      { numRuns: 200 },
    );
  });

  it('never exceeds the cap', () => {
    fc.assert(
      fc.property(dpr, (value) => effectivePixelRatio(value) <= PIXEL_RATIO_CAP),
      { numRuns: 200 },
    );
  });
});
