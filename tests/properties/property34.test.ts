// Feature: sleighline-core-game-loop, Property 34: Hidden duration never becomes a Frame_Delta
import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { MAX_FRAME_DELTA } from '../../src/config';
import { NO_TIMESTAMP, frameDeltaFromTimestamps, timestampAfterVisibility } from '../../src/main';

describe('Property 34: Hidden duration never becomes a Frame_Delta', () => {
  /**
   * **Validates: Requirements 10.7**
   */
  it('first frame after resume has dt 0 and no dt exceeds MAX_FRAME_DELTA', () => {
    fc.assert(
      fc.property(
        fc.array(fc.double({ min: 1, max: 100, noNaN: true }), { minLength: 1, maxLength: 20 }),
        fc.double({ min: 0, max: 1e9, noNaN: true }),
        fc.double({ min: 0, max: 1e9, noNaN: true }),
        fc.array(fc.double({ min: 1, max: 100, noNaN: true }), { maxLength: 20 }),
        (visibleGapsMs, hiddenMs, startMs, afterGapsMs) => {
          let now = startMs;
          let last = NO_TIMESTAMP;
          const step = (t: number): number => {
            const dt = frameDeltaFromTimestamps(last, t);
            last = t;
            return dt;
          };
          const dts: number[] = [step(now)];
          for (const g of visibleGapsMs) dts.push(step((now += g)));

          // Tab hidden: visibilitychange clears the timestamp; the loop ignores frames while hidden.
          last = timestampAfterVisibility(true, last);
          now += hiddenMs;
          last = timestampAfterVisibility(false, last); // resume event keeps NO_TIMESTAMP

          const firstAfterResume = step(now);
          expect(firstAfterResume).toBe(0);
          dts.push(firstAfterResume);
          for (const g of afterGapsMs) dts.push(step((now += g)));

          for (const dt of dts) {
            expect(dt).toBeGreaterThanOrEqual(0);
            expect(dt).toBeLessThanOrEqual(MAX_FRAME_DELTA);
          }
        },
      ),
      { numRuns: 200 },
    );
  });
});
