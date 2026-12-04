// Feature: sleighline-core-game-loop, Property 5: Window blur clears input state
import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest';
import fc from 'fast-check';
import { initInput, getInput } from '../../src/input';

type Handler = (e: any) => void;

class FakeTarget {
  handlers = new Map<string, Handler[]>();
  style: Record<string, string> = {};
  addEventListener(type: string, h: Handler): void {
    const list = this.handlers.get(type) ?? [];
    list.push(h);
    this.handlers.set(type, list);
  }
  dispatch(type: string, e: Record<string, unknown> = {}): void {
    for (const h of this.handlers.get(type) ?? []) {
      h({ preventDefault() {}, ...e });
    }
  }
  getBoundingClientRect() {
    return { left: 0, width: 800 };
  }
  setPointerCapture() {}
}

const win = new FakeTarget();
const canvas = new FakeTarget();
const button = new FakeTarget();

const keyCode = fc.constantFrom('KeyA', 'KeyD', 'ArrowLeft', 'ArrowRight', 'Space');
const priorEvent = fc.oneof(
  fc.record({ kind: fc.constant('keydown' as const), code: keyCode }),
  fc.record({ kind: fc.constant('keyup' as const), code: keyCode }),
  fc.record({ kind: fc.constant('mouse' as const), x: fc.integer({ min: -200, max: 1000 }) }),
  fc.record({
    kind: fc.constant('touch' as const),
    origin: fc.integer({ min: 0, max: 800 }),
    x: fc.integer({ min: -200, max: 1000 }),
  }),
  fc.record({ kind: fc.constant('button' as const) }),
);

describe('Property 5: Window blur clears input state', () => {
  beforeAll(() => {
    vi.stubGlobal('window', win);
    initInput(canvas as any, button as any);
  });
  afterAll(() => {
    vi.unstubAllGlobals();
  });

  /**
   * **Validates: Requirements 3.9**
   */
  it('after blur, steer is 0, no action is pending, and no key remains held', () => {
    fc.assert(
      fc.property(fc.array(priorEvent, { maxLength: 30 }), (events) => {
        for (const ev of events) {
          switch (ev.kind) {
            case 'keydown':
              win.dispatch('keydown', { code: ev.code, repeat: false });
              break;
            case 'keyup':
              win.dispatch('keyup', { code: ev.code });
              break;
            case 'mouse':
              canvas.dispatch('pointermove', { pointerType: 'mouse', pointerId: 1, clientX: ev.x });
              break;
            case 'touch':
              canvas.dispatch('pointerdown', { pointerType: 'touch', pointerId: 2, clientX: ev.origin });
              canvas.dispatch('pointermove', { pointerType: 'touch', pointerId: 2, clientX: ev.x });
              break;
            case 'button':
              button.dispatch('pointerdown');
              break;
          }
        }

        win.dispatch('blur');

        const after = getInput();
        expect(after.steer).toBe(0);
        expect(after.action).toBe(false);

        // Stale held keys would change the result of a single new key press:
        // a lone left key must give exactly -1, a lone right key exactly +1.
        win.dispatch('keydown', { code: 'KeyA', repeat: false });
        expect(getInput().steer).toBe(-1);
        win.dispatch('keyup', { code: 'KeyA' });
        win.dispatch('keydown', { code: 'KeyD', repeat: false });
        expect(getInput().steer).toBe(1);
        win.dispatch('keyup', { code: 'KeyD' });
        expect(getInput().steer).toBe(0);

        // Held Space must not suppress a fresh press edge after blur.
        win.dispatch('keydown', { code: 'Space', repeat: false });
        expect(getInput().action).toBe(true);
        win.dispatch('keyup', { code: 'Space' });
        win.dispatch('blur');
      }),
      { numRuns: 200 },
    );
  });
});
