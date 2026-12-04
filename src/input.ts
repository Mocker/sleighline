// Unified input. The only module that reads raw DOM input events.
// Pure helpers below take plain values so they can be tested without a DOM.

import { TOUCH_DRAG_STEER_RATIO } from './config';

export interface InputState {
  readonly steer: number; // -1..1
  readonly action: boolean; // true for exactly one frame per press
}

const LEFT_CODES: readonly string[] = ['KeyA', 'ArrowLeft'];
const RIGHT_CODES: readonly string[] = ['KeyD', 'ArrowRight'];
const ACTION_CODE = 'Space';
const PAUSE_CODES: readonly string[] = ['KeyP', 'Escape'];

// ---------------------------------------------------------------------------
// Pure helpers
// ---------------------------------------------------------------------------

export function clampSteer(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(-1, Math.min(1, value));
}

/** Held key codes -> steer. Left only: -1, right only: 1, both or neither: 0. */
export function keysToSteer(heldCodes: ReadonlySet<string>): number {
  const left = LEFT_CODES.some((c) => heldCodes.has(c));
  const right = RIGHT_CODES.some((c) => heldCodes.has(c));
  return (right ? 1 : 0) - (left ? 1 : 0);
}

/** True when any steering key is held (including a left+right pair that cancels). */
export function anySteerKeyHeld(heldCodes: ReadonlySet<string>): boolean {
  return LEFT_CODES.some((c) => heldCodes.has(c)) || RIGHT_CODES.some((c) => heldCodes.has(c));
}

/** Pointer X -> steer: offset from canvas center over half the canvas width, clamped. */
export function pointerOffsetToSteer(pointerX: number, canvasLeft: number, canvasWidth: number): number {
  if (!(canvasWidth > 0)) return 0;
  const half = canvasWidth / 2;
  return clampSteer((pointerX - (canvasLeft + half)) / half);
}

/** Touch drag -> steer: horizontal drag distance times the drag-to-steer ratio, clamped. */
export function touchDragToSteer(
  originX: number,
  currentX: number,
  ratio: number = TOUCH_DRAG_STEER_RATIO,
): number {
  return clampSteer((currentX - originX) * ratio);
}

/** Keyboard overrides pointer while any direction key is held. */
export function resolveSteer(heldCodes: ReadonlySet<string>, pointerSteer: number): number {
  return anySteerKeyHeld(heldCodes) ? keysToSteer(heldCodes) : clampSteer(pointerSteer);
}

/** One-frame action edge. `press()` sets it; `consume()` reads and clears it. */
export interface ActionLatch {
  press(): void;
  peek(): boolean;
  consume(): boolean;
  reset(): void;
}

export function createActionLatch(): ActionLatch {
  let pending = false;
  return {
    press() {
      pending = true;
    },
    peek() {
      return pending;
    },
    consume() {
      const was = pending;
      pending = false;
      return was;
    },
    reset() {
      pending = false;
    },
  };
}

// ---------------------------------------------------------------------------
// DOM wiring
// ---------------------------------------------------------------------------

const heldKeys = new Set<string>();
const latch = createActionLatch();
const pauseLatch = createActionLatch();
let pointerSteer = 0;
let touchOriginX: number | null = null;
let touchPointerId: number | null = null;
let canvasRef: HTMLCanvasElement | null = null;

function resetInput(): void {
  heldKeys.clear();
  latch.reset();
  pointerSteer = 0;
  touchOriginX = null;
  touchPointerId = null;
}

/**
 * `actionButton` is optional: when the HUD owns the button and forwards presses through
 * `pressAction`, omit it so a single press cannot fire twice.
 */
export function initInput(canvas: HTMLCanvasElement, actionButton?: HTMLElement | null): void {
  canvasRef = canvas;
  resetInput();
  canvas.style.touchAction = 'none';

  window.addEventListener('keydown', (e: KeyboardEvent) => {
    const code = e.code;
    const isSteer = LEFT_CODES.includes(code) || RIGHT_CODES.includes(code);
    if (isSteer || code === ACTION_CODE) e.preventDefault();
    if (PAUSE_CODES.includes(code)) {
      if (!e.repeat) pauseLatch.press();
      return;
    }
    if (code === ACTION_CODE) {
      // Edge only: ignore auto-repeat and keys already held.
      if (!e.repeat && !heldKeys.has(code)) latch.press();
      heldKeys.add(code);
    } else if (isSteer) {
      heldKeys.add(code);
    }
  });

  window.addEventListener('keyup', (e: KeyboardEvent) => {
    heldKeys.delete(e.code);
  });

  window.addEventListener('blur', resetInput);

  canvas.addEventListener('pointerdown', (e: PointerEvent) => {
    if (e.pointerType === 'touch') {
      touchPointerId = e.pointerId;
      touchOriginX = e.clientX;
      pointerSteer = 0;
      canvas.setPointerCapture?.(e.pointerId);
    }
  });

  canvas.addEventListener('pointermove', (e: PointerEvent) => {
    if (e.pointerType === 'touch') {
      if (e.pointerId === touchPointerId && touchOriginX !== null) {
        pointerSteer = touchDragToSteer(touchOriginX, e.clientX);
      }
    } else if (canvasRef) {
      const rect = canvasRef.getBoundingClientRect();
      pointerSteer = pointerOffsetToSteer(e.clientX, rect.left, rect.width);
    }
  });

  const endTouch = (e: PointerEvent): void => {
    if (e.pointerType === 'touch' && e.pointerId === touchPointerId) {
      touchPointerId = null;
      touchOriginX = null;
      pointerSteer = 0;
    }
  };
  canvas.addEventListener('pointerup', endTouch);
  canvas.addEventListener('pointercancel', endTouch);

  actionButton?.addEventListener('pointerdown', (e: PointerEvent) => {
    e.preventDefault();
    latch.press();
  });
}

/** Sets the one-frame action edge directly (used by the HUD's on-screen button). */
export function pressAction(): void {
  latch.press();
}

// Reused every call so the per-frame read allocates nothing. Callers must not retain it.
const inputSnapshot = { steer: 0, action: false };

export function getInput(): InputState {
  inputSnapshot.steer = resolveSteer(heldKeys, pointerSteer);
  inputSnapshot.action = latch.peek();
  return inputSnapshot;
}

/** Reads and clears the one-frame pause-toggle edge (P or Escape). */
export function consumePause(): boolean {
  return pauseLatch.consume();
}

/** Reads and clears the one-frame action edge. */
export function consumeAction(): boolean {
  return latch.consume();
}
