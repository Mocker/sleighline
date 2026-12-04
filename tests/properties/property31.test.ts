// Feature: sleighline-core-game-loop, Property 31: Frame delta is the clamped inter-frame interval
import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { MAX_FRAME_DELTA } from '../../src/config';
import { NO_TIMESTAMP, clampFrameDelta, frameDeltaFromTimestamps } from '../../src/main';

describe('Property 31: Frame delta is the clamped inter-frame interval', () => {
  /**
   * **Validates: Requirements 10.1, 10.2**
   */
  it('frame delta equals elapsed seconds, clamped to MAX_FRAME_DELTA', () => {
    fc.assert(
      fc.property(
        fc.double({ min: 0, max: 1e7, noNaN: true }),
        fc.double({ min: 0, max: 100000, noNaN: true }),
        (lastMs, elapsedMs) => {
          const nowMs = lastMs + elapsedMs;
          const dt = frameDeltaFromTimestamps(lastMs, nowMs);
          const expected = Math.min((nowMs - lastMs) / 1000, MAX_FRAME_DELTA);
          expect(dt).toBeCloseTo(expected, 12);
          expect(dt).toBeGreaterThanOrEqual(0);
          expect(dt).toBeLessThanOrEqual(MAX_FRAME_DELTA);
        },
      ),
      { numRuns: 200 },
    );
  });

  /**
   * **Validates: Requirements 10.1, 10.2**
   */
  it('passes small intervals through unchanged and caps large ones', () => {
    fc.assert(
      fc.property(fc.double({ min: 0, max: 1000, noNaN: true }), (seconds) => {
        const dt = clampFrameDelta(seconds);
        if (seconds <= MAX_FRAME_DELTA) expect(dt).toBe(seconds);
        else expect(dt).toBe(MAX_FRAME_DELTA);
      }),
      { numRuns: 200 },
    );
  });

  /**
   * **Validates: Requirements 10.1, 10.2**
   */
  it('never yields a negative, non-finite, or oversized delta; no previous timestamp gives 0', () => {
    fc.assert(
      fc.property(fc.double(), fc.double(), (lastMs, nowMs) => {
        const dt = frameDeltaFromTimestamps(lastMs, nowMs);
        expect(Number.isFinite(dt)).toBe(true);
        expect(dt).toBeGreaterThanOrEqual(0);
        expect(dt).toBeLessThanOrEqual(MAX_FRAME_DELTA);
        expect(frameDeltaFromTimestamps(NO_TIMESTAMP, nowMs)).toBe(0);
      }),
      { numRuns: 200 },
    );
  });
});
