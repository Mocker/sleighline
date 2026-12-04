// Feature: sleighline-core-game-loop, Property 23: Event flashes last exactly the configured duration
import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { HUD_FLASH_DURATION } from '../../src/config';
import { advanceFlash, createFlashTracker, type FlashKind } from '../../src/hud';

const DURATION_MS = Math.round(HUD_FLASH_DURATION * 1000);

describe('Property 23: Event flashes last exactly the configured duration', () => {
  /**
   * **Validates: Requirements 8.4, 8.5**
   */
  it('shows the flash while accumulated dt < duration and clears it once the duration is reached', () => {
    fc.assert(
      fc.property(
        fc.constantFrom<FlashKind>('perfect', 'overheat'),
        // dt splits in whole milliseconds so the accumulated total is exact.
        fc.array(fc.integer({ min: 1, max: 250 }), { minLength: 1, maxLength: 100 }),
        (kind, dtsMs) => {
          const t = createFlashTracker();
          // Event frame: flash starts immediately.
          expect(advanceFlash(t, kind, 0.016)).toBe(kind);

          let accMs = 0;
          for (const ms of dtsMs) {
            accMs += ms;
            const shown = advanceFlash(t, null, ms / 1000);
            if (accMs < DURATION_MS) {
              expect(shown).toBe(kind);
            } else if (accMs === DURATION_MS) {
              // Exact boundary: summing ms/1000 in floats can leave ~1e-16 remaining, so accept either.
              expect([kind, null]).toContain(shown);
              if (shown === null) break;
            } else {
              expect(shown).toBeNull();
              break;
            }
          }
        },
      ),
      { numRuns: 200 },
    );
  });
});
