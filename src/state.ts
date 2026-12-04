// Run state, phase transitions (menu -> racing -> done -> menu), score and
// high-score persistence, and the fixed per-frame update order.
//
// Design notes:
// - Module updates are injected through `deps.fns` (defaulting to the real
//   sleigh/track/hud `update` functions). Tests pass spies there and assert
//   call order without having to spy on ES module namespaces.
// - Clock: `RunState.clock` is simulated seconds since run start. It advances
//   by `dt` while racing and while done (never wall-clock), is reset to 0 at
//   run start, and `doneAt` is the `clock` value when `done` was entered. The
//   restart lockout compares `clock - doneAt` to RESTART_LOCKOUT.
// - Score: see `computeScore`. It is stored in `RunState.score` on entering done.
import {
  HIGH_SCORE_STORAGE_KEY,
  RESTART_LOCKOUT,
  RUN_DURATION,
  SCORE_COAL_PENALTY,
  SCORE_PERFECT_BONUS,
  SLEIGH_BASE_SPEED,
} from './config';
import { consumeAction, type InputState } from './input';
import * as hudMod from './hud';
import * as sleighMod from './sleigh';
import * as pickupsMod from './pickups';
import * as obstaclesMod from './obstacles';
import * as audioMod from './audio';
import * as trackMod from './track';
import type { HudHandle } from './hud';
import type { SleighObject } from './sleigh';
import type { PickupsState } from './pickups';
import type { ObstaclesState } from './obstacles';
import type { AudioState } from './audio';
import type { TrackState } from './track';

export type Phase = 'menu' | 'racing' | 'done';

export interface RunState {
  phase: Phase;
  distanceTraveled: number;
  speed: number;
  needle: number;
  perfectCount: number;
  weakCount: number;
  overheatCount: number;
  coal: number;
  timeRemaining: number;
  /** Seconds-since-run-start timestamp (`clock` value) when `done` was entered. */
  doneAt: number;
  highScore: number;
  /** Single-frame flag for HUD flashes. */
  lastEvent: RunEvent | null;
  /** Simulated seconds since run start; advances while racing and done. */
  clock: number;
  /** Final score of the last finished run (0 until a run ends). */
  score: number;
  /** Seconds left on the temporary speed bonus granted by a perfect boost. */
  perfectBoostRemaining: number;
  /** Current extra speed from that bonus (0 when none); added to `speed` for distance and scroll. */
  speedBonus: number;
  /** Rhythm multiplier, integer >= 1; applies only to delivery and pickup score. */
  multiplier: number;
  maxMultiplierReached: number;
  /** Accumulated (already multiplied) delivery and pickup score. */
  deliveryPickupScore: number;
  deliveryCount: number;
  invulnerableRemaining: number;
  shakeRemaining: number;
  /** Steering authority factor from ice patches (1 = none). */
  iceSteerFactor: number;
  /** Boost speed refill queued by pickups, consumed by the sleigh. */
  boostRefillPending: number;
  /** Speed loss queued by drone hits, consumed by the sleigh. */
  speedLossPending: number;
  /** Mirror of sleigh.position (lateral offset from road center). */
  laneOffset: number;
  /** True when the last finished run beat the previous high score. */
  highScoreBeaten: boolean;
}

export type RunEvent = 'perfect' | 'overheat' | 'pickup' | 'delivery' | 'drone';

/** Highest priority first. */
const EVENT_PRIORITY: readonly RunEvent[] = ['drone', 'overheat', 'delivery', 'perfect', 'pickup'];

/** Sets `lastEvent` to `candidate` only if it outranks the current value. */
export function setEventIfHigherPriority(runState: RunState, candidate: RunEvent): void {
  const cur = runState.lastEvent;
  if (cur === null || EVENT_PRIORITY.indexOf(candidate) < EVENT_PRIORITY.indexOf(cur)) {
    runState.lastEvent = candidate;
  }
}

export interface UpdateFns {
  sleigh: typeof sleighMod.update;
  pickups: typeof pickupsMod.update;
  obstacles: typeof obstaclesMod.update;
  audio: typeof audioMod.update;
  track: typeof trackMod.update;
  hud: typeof hudMod.update;
}

export interface UpdateDeps {
  sleigh: SleighObject;
  track: TrackState;
  hud: HudHandle;
  /** Game-systems modules; when omitted (older callers/tests) their steps are skipped. */
  pickups?: PickupsState;
  obstacles?: ObstaclesState;
  audio?: AudioState;
  input: InputState;
  /** Optional overrides of the module update functions (for tests). */
  fns?: Partial<UpdateFns>;
}

/** Reads the stored high score; any failure or bad value yields 0, silently. */
export function loadHighScore(): number {
  try {
    const raw = globalThis.localStorage.getItem(HIGH_SCORE_STORAGE_KEY);
    const n = raw === null ? 0 : Number(raw);
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
  } catch {
    return 0;
  }
}

/** Persists `score`; failures are swallowed (the in-memory high score still holds). */
export function saveHighScore(score: number): void {
  try {
    globalThis.localStorage.setItem(HIGH_SCORE_STORAGE_KEY, String(score));
  } catch {
    // Storage unavailable or full: keep the in-memory value, log nothing.
  }
}

export function createRunState(): RunState {
  return {
    phase: 'menu',
    distanceTraveled: 0,
    speed: 0,
    needle: 0,
    perfectCount: 0,
    weakCount: 0,
    overheatCount: 0,
    coal: 0,
    timeRemaining: RUN_DURATION,
    doneAt: 0,
    highScore: loadHighScore(),
    lastEvent: null,
    clock: 0,
    score: 0,
    perfectBoostRemaining: 0,
    speedBonus: 0,
    multiplier: 1,
    maxMultiplierReached: 1,
    deliveryPickupScore: 0,
    deliveryCount: 0,
    invulnerableRemaining: 0,
    shakeRemaining: 0,
    iceSteerFactor: 1,
    boostRefillPending: 0,
    speedLossPending: 0,
    laneOffset: 0,
    highScoreBeaten: false,
  };
}

/**
 * Score = rounded distance + SCORE_PERFECT_BONUS per perfect boost
 * + deliveryPickupScore (optional, default 0) - SCORE_COAL_PENALTY per coal,
 * floored at 0. Non-finite input yields 0. Always a non-negative integer.
 */
export function computeScore(
  rs: Pick<RunState, 'distanceTraveled' | 'perfectCount' | 'coal'> &
    Partial<Pick<RunState, 'deliveryPickupScore'>>,
): number {
  const raw =
    Math.round(rs.distanceTraveled) +
    rs.perfectCount * SCORE_PERFECT_BONUS +
    (rs.deliveryPickupScore ?? 0) -
    rs.coal * SCORE_COAL_PENALTY;
  return Number.isFinite(raw) ? Math.max(0, Math.round(raw)) : 0;
}

function startRun(rs: RunState, sleigh: SleighObject, deps: UpdateDeps): void {
  rs.phase = 'racing';
  rs.distanceTraveled = 0;
  rs.perfectCount = 0;
  rs.weakCount = 0;
  rs.overheatCount = 0;
  rs.coal = 0;
  rs.needle = 0;
  rs.speed = SLEIGH_BASE_SPEED;
  rs.timeRemaining = RUN_DURATION;
  rs.clock = 0;
  rs.doneAt = 0;
  rs.score = 0;
  rs.multiplier = 1;
  rs.maxMultiplierReached = 1;
  rs.deliveryPickupScore = 0;
  rs.deliveryCount = 0;
  rs.perfectBoostRemaining = 0;
  rs.speedBonus = 0;
  rs.invulnerableRemaining = 0;
  rs.shakeRemaining = 0;
  rs.iceSteerFactor = 1;
  rs.boostRefillPending = 0;
  rs.speedLossPending = 0;
  rs.laneOffset = 0;
  rs.highScoreBeaten = false;
  if (deps.pickups) pickupsMod.resetPickups(deps.pickups, rs);
  if (deps.obstacles) obstaclesMod.resetObstacles(deps.obstacles);

  sleigh.position = 0;
  sleigh.speed = SLEIGH_BASE_SPEED;
  sleigh.needle = 0;
  sleigh.bank = 0;
  sleigh.cooldown = 0;
  sleigh.group.rotation.z = 0;
}

function finishRun(rs: RunState): void {
  rs.timeRemaining = 0;
  rs.phase = 'done';
  rs.doneAt = rs.clock;
  rs.score = computeScore(rs);
  rs.highScoreBeaten = rs.score > rs.highScore;
  if (rs.highScoreBeaten) {
    rs.highScore = rs.score;
    saveHighScore(rs.score);
  }
}

export function update(dt: number, runState: RunState, deps: UpdateDeps): void {
  const sleighUpdate = deps.fns?.sleigh ?? sleighMod.update;
  const pickupsUpdate = deps.fns?.pickups ?? pickupsMod.update;
  const obstaclesUpdate = deps.fns?.obstacles ?? obstaclesMod.update;
  const audioUpdate = deps.fns?.audio ?? audioMod.update;
  const trackUpdate = deps.fns?.track ?? trackMod.update;
  const hudUpdate = deps.fns?.hud ?? hudMod.update;

  // Events are single-frame: clear before anything can set a new one.
  runState.lastEvent = null;

  let input = deps.input;
  if (runState.phase === 'menu') {
    if (consumeAction() || input.action) {
      startRun(runState, deps.sleigh, deps);
      // The press that started the run must not also fire a boost this frame.
      input = { steer: input.steer, action: false };
    }
  } else if (runState.phase === 'done') {
    runState.clock += dt;
    if (runState.clock - runState.doneAt >= RESTART_LOCKOUT && (consumeAction() || input.action)) {
      runState.phase = 'menu';
    }
  }

  // Fixed order: sleigh, pickups, obstacles, audio, track, hud. Sleigh distance
  // lands in RunState (sleigh.update writes distanceTraveled), so the rest read
  // only RunState. Pickups/obstacles/audio no-op once phase is not racing.
  sleighUpdate(dt, runState, input, deps.sleigh);

  if (runState.phase === 'racing') {
    runState.clock += dt;
    runState.timeRemaining -= dt;
    if (runState.timeRemaining <= 0) finishRun(runState);
  }

  if (deps.pickups) pickupsUpdate(dt, runState, deps.pickups);
  if (deps.obstacles) obstaclesUpdate(dt, runState, deps.obstacles);
  if (deps.audio) audioUpdate(dt, runState, deps.audio);
  trackUpdate(dt, runState, deps.track);
  hudUpdate(dt, runState, deps.hud);
}
