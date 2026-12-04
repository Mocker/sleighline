// Feature: sleighline-core-game-loop, Property 18: Acceleration and needle sweep are frame-delta-linear and wrap correctly
import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import {
  MAX_FRAME_DELTA,
  NEEDLE_SWEEP_RATE,
  SLEIGH_ACCELERATION,
  SLEIGH_MAX_SPEED,
  SLEIGH_MIN_SPEED,
} from '../../src/config';
import { createSleighState, update } from '../../src/sleigh';
import { createRunState } from '../../src/state';

function runFrame(speed: number, needle: number, dt: number) {
  const runState = createRunState();
  runState.phase = 'racing';
  const sleigh = createSleighState({ rotation: { z: 0 } } as never);
  sleigh.speed = speed;
  sleigh.needle = needle;
  sleigh.cooldown = 0;
  update(dt, runState, { steer: 0, action: false }, sleigh);
  return { runState, sleigh };
}

/** Distance between two values on the unit circle. */
function circularDistance(a: number, b: number): number {
  const d = Math.abs(a - b) % 1;
  return Math.min(d, 1 - d);
}

describe('Property 18: Acceleration and needle sweep are frame-delta-linear and wrap correctly', () => {
  /**
   * **Validates: Requirements 6.1**
   */
  it('speed increases by SLEIGH_ACCELERATION * dt, capped at SLEIGH_MAX_SPEED', () => {
    fc.assert(
      fc.property(
        fc.double({ min: SLEIGH_MIN_SPEED, max: SLEIGH_MAX_SPEED, noNaN: true }),
        fc.double({ min: 0.0001, max: MAX_FRAME_DELTA, noNaN: true }),
        (speed, dt) => {
          const { sleigh, runState } = runFrame(speed, 0, dt);
          const expected = Math.min(speed + SLEIGH_ACCELERATION * dt, SLEIGH_MAX_SPEED);
          expect(sleigh.speed).toBeCloseTo(expected, 9);
          expect(sleigh.speed).toBeGreaterThanOrEqual(speed);
          expect(sleigh.speed).toBeLessThanOrEqual(SLEIGH_MAX_SPEED);
          expect(runState.speed).toBe(sleigh.speed);
        },
      ),
      { numRuns: 200 },
    );
  });

  /**
   * **Validates: Requirements 7.1, 7.2**
   */
  it('needle advances by NEEDLE_SWEEP_RATE * dt modulo 1, including wrap cases', () => {
    fc.assert(
      fc.property(
        fc.double({ min: 0, max: 0.999999, noNaN: true }),
        fc.double({ min: 0.0001, max: MAX_FRAME_DELTA, noNaN: true }),
        (needle, dt) => {
          const { sleigh, runState } = runFrame(SLEIGH_BASE(), needle, dt);
          expect(sleigh.needle).toBeGreaterThanOrEqual(0);
          expect(sleigh.needle).toBeLessThan(1);
          expect(circularDistance(sleigh.needle, needle + NEEDLE_SWEEP_RATE * dt)).toBeLessThan(1e-9);
          expect(runState.needle).toBe(sleigh.needle);
        },
      ),
      { numRuns: 200 },
    );
  });

  /**
   * **Validates: Requirements 7.1, 7.2**
   */
  it('wraps to a small value when the sweep crosses 1', () => {
    fc.assert(
      fc.property(
        fc.double({ min: 0.0001, max: MAX_FRAME_DELTA, noNaN: true }),
        fc.double({ min: 0.0001, max: 0.9999, noNaN: true }),
        (dt, frac) => {
          const step = NEEDLE_SWEEP_RATE * dt;
          // Start within one step of 1 so the frame must wrap.
          const needle = 1 - step * frac;
          const { sleigh } = runFrame(SLEIGH_BASE(), needle, dt);
          expect(sleigh.needle).toBeLessThan(step);
          expect(sleigh.needle).toBeCloseTo(step * (1 - frac), 9);
        },
      ),
      { numRuns: 200 },
    );
  });
});

function SLEIGH_BASE(): number {
  return (SLEIGH_MIN_SPEED + SLEIGH_MAX_SPEED) / 2;
}
