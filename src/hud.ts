// HUD: the only module that writes HUD DOM. Reads RunState, never writes it.
// line-limit-exception: HUD DOM creation, flash/state-label logic and update live together so this
// is the single module that touches HUD DOM; splitting would scatter that ownership.
//
// Action button design: the HUD creates and owns the ACTION button (inside `root`) and wires its
// `pointerdown` to `onAction` exactly once. The old static #action-button in index.html was removed.
// Do NOT also pass `hud.actionButton` to input.ts `initInput`, or a press fires twice. main.ts
// should pass an `onAction` that feeds the input action latch, and a detached/dummy element (or
// the canvas-only wiring) to initInput's button parameter.
//
// Flash edge detection: RunState.lastEvent is a single-frame flag, but this module does not rely on
// it being reset. A flash starts only on a transition: lastEvent non-null AND different from the
// previously seen value (null -> 'perfect', or 'perfect' -> 'overheat'). While the same stale value
// persists it does not retrigger. See `advanceFlash`.

import { HUD_FLASH_DURATION, NICE_DELIVERY_THRESHOLD, SWEET_SPOT_MAX, SWEET_SPOT_MIN } from './config';
import type { RunState } from './state';

export type FlashKind = 'perfect' | 'overheat';

/** Start-menu instructions, one line each. */
export const MENU_HELP: readonly string[] = [
  'STEER: A / D or arrow keys (touch: drag)',
  'BOOST: press SPACE when the needle is in the gold zone for a speed burst. Red zone = overheat: coal and lost speed.',
  'DELIVER: steer toward a chimney and get close; presents drop automatically.',
  'COLLECT bells and candy canes for points, multiplier and boost.',
  'AVOID drones (slow you down, reset multiplier). Ice patches cut your steering.',
  'PAUSE: P or ESC.',
];

/** Mutable flash timer, updated in place so steady-state frames allocate nothing. */
export interface FlashTracker {
  seen: FlashKind | null; // last lastEvent value observed
  kind: FlashKind | null; // flash currently showing, or null
  remaining: number; // seconds left on the current flash
}

export function createFlashTracker(): FlashTracker {
  return { seen: null, kind: null, remaining: 0 };
}

/** Pure-ish flash timing: mutates `t`. Returns the flash kind to show this frame, or null. */
export function advanceFlash(
  t: FlashTracker,
  event: FlashKind | null,
  dt: number,
  duration: number = HUD_FLASH_DURATION,
): FlashKind | null {
  if (event !== null && event !== t.seen) {
    t.kind = event;
    t.remaining = duration;
  } else if (t.kind !== null) {
    t.remaining -= dt;
    if (t.remaining <= 0) {
      t.kind = null;
      t.remaining = 0;
    }
  }
  t.seen = event;
  return t.kind;
}

/** Seconds -> "m:ss". Rounds up to whole seconds; negative and non-finite values show 0:00. */
export function formatTime(seconds: number): string {
  const total = Number.isFinite(seconds) && seconds > 0 ? Math.ceil(seconds) : 0;
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

/** NICE_Line text for the game-over screen. Returns constant strings, so it never allocates. */
export function formatNiceLine(deliveryCount: number): string {
  return Number.isFinite(deliveryCount) && deliveryCount >= NICE_DELIVERY_THRESHOLD ? 'NAUGHTY — and proud' : 'PENDING';
}

export interface HudHandle {
  readonly actionButton: HTMLElement;
  /** Mute_Toggle button. A UI control in a corner, not a gameplay input. */
  readonly muteButton: HTMLElement;
  /** Pause button (touch/mouse equivalent of P / Escape). */
  readonly pauseButton: HTMLElement;
  /** Overlay shown while the run is paused. */
  readonly pausePanel: HTMLElement;
  /** Current mute state, kept in sync by main.ts. The HUD only displays it (no audio.ts import). */
  audioMuted: boolean;
  readonly flash: FlashTracker;
  readonly nodes: {
    needle: HTMLElement;
    speed: HTMLElement;
    timer: HTMLElement;
    coal: HTMLElement;
    multiplier: HTMLElement;
    deliveries: HTMLElement;
    invuln: HTMLElement;
    perfect: HTMLElement;
    overheat: HTMLElement;
    menu: HTMLElement;
    gameOver: HTMLElement;
    goDistance: HTMLElement;
    goPerfect: HTMLElement;
    goCoal: HTMLElement;
    goHigh: HTMLElement;
    goScore: HTMLElement;
    goDeliveries: HTMLElement;
    goMaxMult: HTMLElement;
    goNewHigh: HTMLElement;
    goNice: HTMLElement;
  };
  /** Last written values; `undefined` forces the first write. */
  readonly last: {
    needlePct: number;
    speed: number;
    timeSecs: number;
    coal: number;
    multiplier: number;
    deliveries: number;
    invulnActive: boolean;
    flash: FlashKind | null | undefined;
    phase: RunState['phase'] | undefined;
    goDistance: number;
    goPerfect: number;
    goCoal: number;
    goHigh: number;
    goScore: number;
    goDeliveries: number;
    goMaxMult: number;
    goNewHigh: boolean;
    goNice: string;
    muted: boolean;
  };
}

type Doc = Pick<Document, 'createElement'>;

function make(doc: Doc, cls: string, text?: string, parent?: HTMLElement): HTMLElement {
  const e = doc.createElement('div');
  e.classList.add(cls);
  if (text !== undefined) e.textContent = text;
  if (parent) parent.appendChild(e);
  return e;
}

/** Labelled readout: "<label> <value>". Returns the value node. */
function readout(doc: Doc, parent: HTMLElement, cls: string, label: string, initial: string): HTMLElement {
  const box = make(doc, cls, undefined, parent);
  make(doc, 'hud-label', label, box);
  return make(doc, 'hud-value', initial, box);
}

/** Shows or hides the pause overlay and relabels the pause button. */
export function setPaused(hud: HudHandle, paused: boolean): void {
  hud.pausePanel.style.display = paused ? 'block' : 'none';
  hud.pauseButton.textContent = paused ? 'RESUME' : 'PAUSE';
}

export function createHud(
  root: HTMLElement,
  onAction: () => void,
  onMuteToggle: () => void = () => {},
  onPauseToggle: () => void = () => {},
): HudHandle {
  const doc: Doc = root.ownerDocument ?? document;

  // Gauge: track with Sweet_Spot and Red_Zone bands, plus the needle.
  const gauge = make(doc, 'hud-gauge', undefined, root);
  const sweet = make(doc, 'hud-sweet', undefined, gauge);
  sweet.style.left = `${SWEET_SPOT_MIN * 100}%`;
  sweet.style.width = `${(SWEET_SPOT_MAX - SWEET_SPOT_MIN) * 100}%`;
  const red = make(doc, 'hud-red', undefined, gauge);
  red.style.left = `${SWEET_SPOT_MAX * 100}%`;
  red.style.width = `${(1 - SWEET_SPOT_MAX) * 100}%`;
  const needle = make(doc, 'hud-needle', undefined, gauge);
  needle.style.left = '0%';

  const stats = make(doc, 'hud-stats', undefined, root);
  const speed = readout(doc, stats, 'hud-stat', 'SPEED', '0');
  const timer = readout(doc, stats, 'hud-stat', 'TIME', formatTime(0));
  const coal = readout(doc, stats, 'hud-stat', 'COAL', '0');
  const multiplier = readout(doc, stats, 'hud-stat', 'MULTIPLIER', '1');
  const deliveries = readout(doc, stats, 'hud-stat', 'DELIVERIES', '0');

  const invuln = make(doc, 'hud-invuln', 'INVULNERABLE', root);
  invuln.style.display = 'none';

  const perfect = make(doc, 'hud-flash-perfect', 'PERFECT', root);
  const overheat = make(doc, 'hud-flash-overheat', 'OVERHEAT', root);
  perfect.style.display = 'none';
  overheat.style.display = 'none';

  const menu = make(doc, 'hud-panel', undefined, root);
  make(doc, 'hud-title', 'SLEIGHLINE', menu);
  const help = make(doc, 'hud-help', undefined, menu);
  for (const line of MENU_HELP) make(doc, 'hud-help-line', line, help);
  make(doc, 'hud-prompt', 'Press SPACE or ACTION to start', menu);

  const pausePanel = make(doc, 'hud-panel', undefined, root);
  make(doc, 'hud-title', 'PAUSED', pausePanel);
  make(doc, 'hud-prompt', 'Press P, ESC or RESUME to continue', pausePanel);
  pausePanel.style.display = 'none';

  const gameOver = make(doc, 'hud-panel', undefined, root);
  make(doc, 'hud-title', 'GAME OVER', gameOver);
  const goScore = readout(doc, gameOver, 'hud-stat', 'SCORE', '0');
  const goNewHigh = make(doc, 'hud-new-high', 'NEW HIGH SCORE!', gameOver);
  goNewHigh.style.display = 'none';
  const goDistance = readout(doc, gameOver, 'hud-stat', 'DISTANCE', '0');
  const goPerfect = readout(doc, gameOver, 'hud-stat', 'PERFECT BOOSTS', '0');
  const goCoal = readout(doc, gameOver, 'hud-stat', 'COAL', '0');
  const goHigh = readout(doc, gameOver, 'hud-stat', 'HIGH SCORE', '0');
  const goDeliveries = readout(doc, gameOver, 'hud-stat', 'DELIVERIES', '0');
  const goMaxMult = readout(doc, gameOver, 'hud-stat', 'MAX MULTIPLIER', 'x1');
  const goNice = make(doc, 'hud-nice', formatNiceLine(0), gameOver);
  make(doc, 'hud-prompt', 'Press SPACE or ACTION to continue', gameOver);
  menu.style.display = 'none';
  gameOver.style.display = 'none';

  const actionButton = doc.createElement('button');
  actionButton.classList.add('hud-action');
  actionButton.textContent = 'ACTION';
  actionButton.addEventListener('pointerdown', (e: Event) => {
    e.preventDefault?.();
    onAction();
  });
  root.appendChild(actionButton);

  // Mute_Toggle: UI-only control. It never touches the input latch, so a click cannot trigger ACTION or steering.
  const muteButton = doc.createElement('button');
  muteButton.classList.add('hud-mute');
  muteButton.textContent = 'SOUND: ON';
  muteButton.tabIndex = -1; // keep Space (ACTION) from also activating the focused button
  muteButton.addEventListener('pointerdown', (e: Event) => {
    e.preventDefault?.();
    e.stopPropagation?.();
    onMuteToggle();
  });
  root.appendChild(muteButton);

  // Pause button: UI-only like the mute button; tabIndex -1 keeps Space from activating it.
  const pauseButton = doc.createElement('button');
  pauseButton.classList.add('hud-pause');
  pauseButton.textContent = 'PAUSE';
  pauseButton.tabIndex = -1;
  pauseButton.addEventListener('pointerdown', (e: Event) => {
    e.preventDefault?.();
    e.stopPropagation?.();
    onPauseToggle();
  });
  root.appendChild(pauseButton);

  return {
    actionButton,
    muteButton,
    pauseButton,
    pausePanel,
    audioMuted: false,
    flash: createFlashTracker(),
    nodes: { needle, speed, timer, coal, multiplier, deliveries, invuln, perfect, overheat, menu, gameOver, goDistance, goPerfect, goCoal, goHigh, goScore, goDeliveries, goMaxMult, goNewHigh, goNice },
    last: {
      needlePct: 0,
      speed: 0,
      timeSecs: 0,
      coal: 0,
      multiplier: 1,
      deliveries: 0,
      invulnActive: false,
      flash: undefined,
      phase: undefined,
      goDistance: 0,
      goPerfect: 0,
      goCoal: 0,
      goHigh: 0,
      goScore: 0,
      goDeliveries: 0,
      goMaxMult: 1,
      goNewHigh: false,
      goNice: formatNiceLine(0),
      muted: false,
    },
  };
}

export function update(dt: number, runState: RunState, hud: HudHandle): void {
  const { nodes: n, last } = hud;

  // Gauge needle, 0.1% resolution so tiny float changes do not cause writes.
  const pct = Math.round(Math.min(1, Math.max(0, runState.needle)) * 1000) / 10;
  if (pct !== last.needlePct) {
    last.needlePct = pct;
    n.needle.style.left = `${pct}%`;
  }

  const speed = Math.round(runState.speed);
  if (speed !== last.speed) {
    last.speed = speed;
    n.speed.textContent = String(speed);
  }

  // Compare whole seconds first so formatTime only allocates when the displayed second changes.
  const secs = runState.timeRemaining > 0 ? Math.ceil(runState.timeRemaining) : 0;
  if (secs !== last.timeSecs) {
    last.timeSecs = secs;
    n.timer.textContent = formatTime(secs);
  }

  if (runState.coal !== last.coal) {
    last.coal = runState.coal;
    n.coal.textContent = String(runState.coal);
  }

  if (runState.multiplier !== last.multiplier) {
    last.multiplier = runState.multiplier;
    n.multiplier.textContent = `x${runState.multiplier}`;
  }

  if (runState.deliveryCount !== last.deliveries) {
    last.deliveries = runState.deliveryCount;
    n.deliveries.textContent = String(runState.deliveryCount);
  }

  const invuln = runState.invulnerableRemaining > 0;
  if (invuln !== last.invulnActive) {
    last.invulnActive = invuln;
    n.invuln.style.display = invuln ? 'block' : 'none';
  }

  if (hud.audioMuted !== last.muted) {
    last.muted = hud.audioMuted;
    hud.muteButton.textContent = hud.audioMuted ? 'SOUND: OFF' : 'SOUND: ON';
  }

  const ev = runState.lastEvent;
  const flash = advanceFlash(hud.flash, ev === 'perfect' || ev === 'overheat' ? ev : null, dt);
  if (flash !== last.flash) {
    last.flash = flash;
    n.perfect.style.display = flash === 'perfect' ? 'block' : 'none';
    n.overheat.style.display = flash === 'overheat' ? 'block' : 'none';
  }

  if (runState.phase !== last.phase) {
    last.phase = runState.phase;
    n.menu.style.display = runState.phase === 'menu' ? 'block' : 'none';
    n.gameOver.style.display = runState.phase === 'done' ? 'block' : 'none';
  }

  if (runState.phase === 'done') {
    const dist = Math.round(runState.distanceTraveled);
    if (dist !== last.goDistance) {
      last.goDistance = dist;
      n.goDistance.textContent = String(dist);
    }
    if (runState.perfectCount !== last.goPerfect) {
      last.goPerfect = runState.perfectCount;
      n.goPerfect.textContent = String(runState.perfectCount);
    }
    if (runState.coal !== last.goCoal) {
      last.goCoal = runState.coal;
      n.goCoal.textContent = String(runState.coal);
    }
    const high = Math.round(runState.highScore);
    if (high !== last.goHigh) {
      last.goHigh = high;
      n.goHigh.textContent = String(high);
    }
    if (runState.score !== last.goScore) {
      last.goScore = runState.score;
      n.goScore.textContent = String(runState.score);
    }
    if (runState.deliveryCount !== last.goDeliveries) {
      last.goDeliveries = runState.deliveryCount;
      n.goDeliveries.textContent = String(runState.deliveryCount);
    }
    if (runState.maxMultiplierReached !== last.goMaxMult) {
      last.goMaxMult = runState.maxMultiplierReached;
      n.goMaxMult.textContent = `x${runState.maxMultiplierReached}`;
    }
    if (runState.highScoreBeaten !== last.goNewHigh) {
      last.goNewHigh = runState.highScoreBeaten;
      n.goNewHigh.style.display = runState.highScoreBeaten ? 'block' : 'none';
    }
    const nice = formatNiceLine(runState.deliveryCount);
    if (nice !== last.goNice) {
      last.goNice = nice;
      n.goNice.textContent = nice;
    }
  }
}
