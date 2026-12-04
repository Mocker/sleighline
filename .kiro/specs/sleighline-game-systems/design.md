# Design Document

## Overview

This feature adds four gameplay systems on top of the existing SLEIGHLINE core loop: chimney deliveries, bell/candy-cane pickups with a rhythm multiplier, drone/ice-patch obstacles, and WebAudio sound effects. It also extends scoring, the game-over screen, and `RunState.lastEvent`.

Three new modules are created: `src/pickups.ts`, `src/obstacles.ts`, `src/audio.ts`. Each follows the existing module shape seen in `src/track.ts` and `src/sleigh.ts`: a seeded-RNG placement step run once at track/run creation, a pure `update(dt, runState, ...)` function called from `src/state.ts` in a fixed order, and no DOM access (DOM stays in `src/hud.ts`, per `.kiro/steering/structure.md`). `src/state.ts` and `src/config.ts` are extended; `src/sleigh.ts` gains an ACTION-routing hook and an ice-steering multiplier input; `src/hud.ts` gains new readouts and the Mute_Toggle.

## Architecture

The existing per-frame order in `RunState.update` (`src/state.ts`) is:

```
sleigh.update -> track.update -> hud.update
```

This feature inserts the new modules between sleigh and track, and audio after sleigh (audio reacts to events the sleigh/pickup/obstacle updates set on `RunState`, so it runs last among gameplay modules, before HUD):

```
sleigh.update -> pickups.update -> obstacles.update -> audio.update -> track.update -> hud.update
```

- `sleigh.update` still owns movement, needle, and boost/drop routing (it needs to know Delivery_Window_Active to decide whether ACTION drops or boosts, so pickups' delivery-window check must happen before sleigh resolves ACTION — see below for the ordering refinement this forces).
- `pickups.update` owns Chimney delivery-window detection, Drop resolution, Chimney/Bell/Candy_Cane collision, Multiplier, and the delivery/pickup score accumulator.
- `obstacles.update` owns Drone collision, Invulnerability, Screen_Shake, and Ice_Patch steering-factor computation.
- `audio.update` reads `RunState.lastEvent` (and phase, and mute state) and plays at most one sound per frame.
- `track.update` is unchanged; it continues to scroll/recycle road segments. Chimneys, pickups, and obstacles are positioned by `Track_Distance` (same longitudinal coordinate space as the existing segment system) and recycled by their own modules, independent of `track.ts` internals, per the "do not reach into each other's internals" rule in `structure.md`.
- `hud.update` is unchanged in call position; it now also reads the new `RunState` fields and a few handles.

### Ordering refinement: Delivery_Window_Active must be known before ACTION is resolved

`sleigh.update` currently calls `consumeAction()` internally to decide boost. Requirement 1.4/1.7 need Delivery_Window_Active, which depends on the Sleigh's `position` (Lane_Offset) and `distanceTraveled` (Track_Distance) *before* this frame's movement is applied, since the window check and the ACTION press happen in the same frame using the Sleigh's current state. To keep `sleigh.ts` free of Chimney internals (Requirement 7.4), the direction of the dependency is inverted:

1. `src/state.ts` calls a new pure predicate `pickupsMod.deliveryWindowActive(runState, pickups)` to compute Delivery_Window_Active for the frame, using the Sleigh's state as of the *previous* frame's final position (same value HUD would show). This is stored on `RunState.deliveryWindowActive` (a plain boolean field the sleigh and HUD may both read, mirroring how `RunState.speed`/`needle` are already the shared channel between `sleigh.ts` and the rest of the game).
2. `sleigh.update` reads `runState.deliveryWindowActive` to decide whether a consumed ACTION press performs a Drop (no boost math at all — it still clears `cooldown`/`needle` reset is *not* applied, since Drop uses its own cooldown constant) or the existing boost.
3. If `sleigh.update` observes `deliveryWindowActive` and a press, it sets `runState.pendingDrop = true` for that frame instead of running boost math, and starts `sleigh.cooldown = DROP_BOOST_COOLDOWN`.
4. `pickups.update` (running right after `sleigh.update`) reads `runState.pendingDrop`, performs the nearest-chimney Delivery (or no-op if none actually still satisfies the window — e.g. it was delivered by another means this same frame, which cannot happen since Drop is the only delivery trigger, but the check is kept for safety), accumulates score, bumps the Multiplier, and clears `pendingDrop`.

This keeps `sleigh.ts` ignorant of Chimney/pickup data structures (it only reads/writes primitive `RunState` fields), satisfying Requirement 7.4, while still meeting the one-ACTION-does-one-thing requirement (1.4).

### Module responsibility table (extends `structure.md`)

| Module | Owns | Reads from RunState | Writes to RunState |
|---|---|---|---|
| `pickups.ts` | Chimneys, Bells, Candy_Canes, Multiplier, delivery/pickup score accumulator, delivery count | `distanceTraveled`, `laneOffset`, `phase`, `pendingDrop` | `deliveryWindowActive`, `multiplier`, `maxMultiplierReached`, `deliveryPickupScore`, `deliveryCount`, `lastEvent` (pickup/delivery), `pendingDrop` (clears) |
| `obstacles.ts` | Drones, Ice_Patches, Invulnerability, Screen_Shake, ice steering factor | `distanceTraveled`, `laneOffset`, `phase` | `invulnerableRemaining`, `shakeRemaining`, `iceSteerFactor`, `multiplier` (reset), `speed`, `lastEvent` (drone) |
| `audio.ts` | WebAudio graph, Mute_Toggle state, First_Interaction gating | `lastEvent`, `phase` | none (side-effecting only) |

## Components and Interfaces

### `src/config.ts` additions

```typescript
// Chimney deliveries
export const CHIMNEY_SEED = 20241225;
export const CHIMNEY_SPACING = 60;
export const DELIVERY_WINDOW_HALF_LENGTH = 4;
export const DELIVERY_LATERAL_THRESHOLD = 3;
export const DROP_BOOST_COOLDOWN = 0.5;
export const PRESENT_FALL_DURATION = 0.5;

// Pickups and multiplier
export const PICKUP_SEED = 20241226;
export const PICKUP_SPACING = 25;
export const PICKUP_COLLECT_RADIUS = 1.5;
export const SCORE_BELL = 10;
export const SCORE_CANDY_CANE = 15;
export const SCORE_DELIVERY = 100;
export const PICKUP_BOOST_REFILL = 6; // same units as sleigh.speed gain
export const MULTIPLIER_MAX = 8;

// Obstacles
export const OBSTACLE_SEED = 20241227;
export const OBSTACLE_SPACING = 45;
export const DRONE_SPEED_LOSS = 10;
export const INVULNERABILITY_DURATION = 1;
export const ICE_STEERING_FACTOR = 0.4;
export const SHAKE_DURATION = 0.3;
export const SHAKE_MAGNITUDE = 0.15;
export const DRONE_COLLISION_RADIUS = 1.2;
export const ICE_PATCH_COLLISION_RADIUS = 2;

// Scoring / game over
// Reachable: a 150 s run covers >= 1500 units (min speed 10) = 25 chimneys at CHIMNEY_SPACING 60.
export const NICE_DELIVERY_THRESHOLD = 10;

// Audio
export const AUDIO_MAX_SOUND_DURATION = 0.3;
export const AUDIO_VOLUME = 0.2;
export const AUDIO_EVENTS = {
  perfect: { frequency: 880, duration: 0.12, type: 'sine' },
  overheat: { frequency: 160, duration: 0.25, type: 'sawtooth' },
  pickup: { frequency: 1200, duration: 0.08, type: 'square' },
  delivery: { frequency: 660, duration: 0.2, type: 'triangle' },
  drone: { frequency: 90, duration: 0.3, type: 'sawtooth' },
} as const;
```

These follow the existing naming convention (`SCREAMING_SNAKE_CASE`, grouped by system with a comment header, as in the current file). Seeds reuse the `createSeededRng` pattern from `track.ts` and are distinct numeric literals so chimneys/pickups/obstacles do not share a sequence.

### `src/pickups.ts` (new)

```typescript
import * as THREE from 'three';
import { createSeededRng } from './track';
import type { RunState } from './state';

export interface Chimney {
  trackDistance: number;
  side: -1 | 1; // Chimney_Side
  delivered: boolean;
  marker: THREE.Object3D; // visible marker, repositioned by main's scene wiring
}

export interface Pickup {
  trackDistance: number;
  lane: number; // Lane_Offset position
  kind: 'bell' | 'candyCane';
  collected: boolean;
  marker: THREE.Object3D;
}

export interface PickupsState {
  chimneys: Chimney[];
  pickups: Pickup[];
  presentFall: { active: boolean; elapsed: number; chimney: Chimney | null };
}

export function createPickups(scene: THREE.Scene): PickupsState;

/** Pure: Delivery_Window_Active per Requirement 1.3. No mutation. */
export function deliveryWindowActive(
  trackDistance: number,
  laneOffset: number,
  chimneys: readonly Chimney[],
): boolean;

/** Resets chimneys/pickups/multiplier/score/counts to initial state (Requirement 4.4). */
export function resetPickups(state: PickupsState, runState: RunState): void;

export function update(dt: number, runState: RunState, state: PickupsState): void;
```

`update` performs, in order: (a) if `runState.pendingDrop`, resolve the nearest satisfying undelivered chimney, mark delivered, add `SCORE_DELIVERY * multiplier` to `deliveryPickupScore`, increment `deliveryCount`, start the present-fall animation, set `lastEvent` candidate `'delivery'`, clear `pendingDrop`; (b) advance the present-fall animation timer; (c) check pickup collisions by radius, on hit mark collected, add scaled score, increment multiplier (capped), add boost refill (by setting a `runState.boostRefillPending` numeric field that `sleigh.ts` already-existing speed-gain path consumes next tick — reusing the same `speed +=` mechanism as `PERFECT_BOOST_GAIN`), set `lastEvent` candidate `'pickup'`; (d) recompute and write `runState.deliveryWindowActive` for *next* frame's sleigh read, per the ordering in Architecture.

### `src/obstacles.ts` (new)

```typescript
import * as THREE from 'three';
import type { RunState } from './state';

export interface Drone { trackDistance: number; lane: number; marker: THREE.Object3D }
export interface IcePatch { trackDistance: number; lane: number; marker: THREE.Object3D }

export interface ObstaclesState {
  drones: Drone[];
  icePatches: IcePatch[];
}

export function createObstacles(scene: THREE.Scene): ObstaclesState;
export function resetObstacles(state: ObstaclesState): void;

/** Pure: steering multiplier for the current Lane_Offset/Track_Distance (Requirement 3.3/3.6). */
export function steeringFactor(trackDistance: number, laneOffset: number, icePatches: readonly IcePatch[]): number;

export function update(dt: number, runState: RunState, state: ObstaclesState): void;
```

`update` performs: (a) decay `invulnerableRemaining` and `shakeRemaining` by `dt`, floored at 0; (b) if `invulnerableRemaining === 0`, check Drone collisions by radius — on hit, reset `multiplier` to 1, set `speedLossPending = DRONE_SPEED_LOSS` (the sleigh applies it, floored at `SLEIGH_MIN_SPEED`), set `invulnerableRemaining = INVULNERABILITY_DURATION`, set `shakeRemaining = SHAKE_DURATION`, set `lastEvent` candidate `'drone'`; (c) compute `iceSteerFactor = steeringFactor(...)` and write it to `runState.iceSteerFactor` for `sleigh.ts` to multiply into its existing `STEER_SPEED * dt` term.

### `src/audio.ts` (new)

```typescript
export interface AudioState {
  ctx: AudioContext | null;
  muted: boolean;
  unlocked: boolean; // First_Interaction occurred
}

export function createAudioState(): AudioState;

/** Call once, on the first keyboard/pointer event (wired from main.ts, mirroring input.ts's DOM-only role). */
export function unlock(state: AudioState): void;

export function setMuted(state: AudioState, muted: boolean): void;

/** Pure: resolves event name to its Config sound parameters, or null for 'null'/unknown. */
export function soundParamsFor(event: RunState['lastEvent']): typeof AUDIO_EVENTS[keyof typeof AUDIO_EVENTS] | null;

export function update(dt: number, runState: RunState, state: AudioState): void;
```

`update` no-ops unless `state.unlocked && !state.muted && runState.phase === 'racing' && runState.lastEvent !== null`. On a qualifying frame it builds a short oscillator/gain-envelope voice from `soundParamsFor(runState.lastEvent)`, clamped to `AUDIO_MAX_SOUND_DURATION`, and schedules its stop — satisfying "generate every sound with WebAudio, no files" and the duration cap. `createAudioState`/`unlock` swallow `AudioContext` construction failures (Requirement 6.5) by catching and leaving `ctx: null`, which makes `update` a permanent no-op.

### `src/state.ts` changes

`RunState` gains:

```typescript
deliveryWindowActive: boolean;
pendingDrop: boolean;
multiplier: number;
maxMultiplierReached: number;
deliveryPickupScore: number;
deliveryCount: number;
invulnerableRemaining: number;
shakeRemaining: number;
iceSteerFactor: number;
boostRefillPending: number;
speedLossPending: number; // set to DRONE_SPEED_LOSS by obstacles.update on a drone hit; consumed (subtracted, clamped to SLEIGH_MIN_SPEED, zeroed) by sleigh.update, because sleigh.update overwrites runState.speed from sleigh.speed each frame
laneOffset: number; // mirror of sleigh.position, written by sleigh.update like `speed`/`needle` already are
```

`lastEvent` type becomes `'perfect' | 'overheat' | 'pickup' | 'delivery' | 'drone' | null`.

`computeScore` signature extends with optional fields, defaulting to 0 so existing call sites and tests (Requirement 4.6) keep working:

```typescript
export function computeScore(
  rs: Pick<RunState, 'distanceTraveled' | 'perfectCount' | 'coal'> &
      Partial<Pick<RunState, 'deliveryPickupScore'>>,
): number {
  const raw = Math.round(rs.distanceTraveled)
    + rs.perfectCount * SCORE_PERFECT_BONUS
    + (rs.deliveryPickupScore ?? 0)
    - rs.coal * SCORE_COAL_PENALTY;
  return Number.isFinite(raw) ? Math.max(0, Math.round(raw)) : 0;
}
```

`update`'s fixed order becomes:

```typescript
sleighUpdate(dt, runState, input, deps.sleigh);
pickupsUpdate(dt, runState, deps.pickups);
obstaclesUpdate(dt, runState, deps.obstacles);
audioUpdate(dt, runState, deps.audio);
trackUpdate(dt, runState, deps.track);
hudUpdate(dt, runState, deps.hud);
```

`lastEvent` priority resolution (Requirement 5.11) lives in `state.ts`'s `update`: each module sets a module-local "candidate" via a small shared helper `setEventIfHigherPriority(runState, candidate)` rather than overwriting `lastEvent` directly, so a later module in the fixed call order cannot stomp a higher-priority event set by an earlier one. Priority order, highest first: `drone`, `overheat`, `delivery`, `perfect`, `pickup`.

`startRun`/`finishRun` are extended: `startRun` resets all the new fields (`multiplier = 1`, `maxMultiplierReached = 1`, `deliveryPickupScore = 0`, `deliveryCount = 0`, `invulnerableRemaining = 0`, `shakeRemaining = 0`, `iceSteerFactor = 1`, `pendingDrop = false`, `boostRefillPending = 0`, `speedLossPending = 0`) and calls `resetPickups`/`resetObstacles`. `finishRun` is unchanged except `computeScore(rs)` now naturally includes `deliveryPickupScore`.

### `src/sleigh.ts` changes

- `update` reads `runState.iceSteerFactor` (default 1 when absent) and multiplies it into the existing `steer * STEER_SPEED * dt` lateral term (Requirement 3.3).
- After computing `sleigh.position`, it writes `runState.laneOffset = sleigh.position` (mirrors the existing `runState.speed = speed` pattern).
- The ACTION branch becomes: if `runState.deliveryWindowActive` and `pressed` and `sleigh.cooldown === 0`, set `runState.pendingDrop = true`, `sleigh.cooldown = DROP_BOOST_COOLDOWN`, skip the needle/boost math entirely (no needle reset, no speed change) — this satisfies 1.4 ("SHALL NOT perform a boost") while leaving the needle sweeping, which is harmless since the player was dropping, not boosting. Otherwise, run the existing boost branch unchanged (1.7).
- `runState.speedLossPending` (if nonzero) is subtracted from `speed` through `clampSpeed` (floor `SLEIGH_MIN_SPEED`) right after the refill, then zeroed, so a drone hit's speed loss persists past the frame (obstacles.ts sets it instead of writing `runState.speed`).
- `runState.boostRefillPending` (if nonzero) is added to `speed` (capped by `clampSpeed`) at the top of the speed computation, then zeroed — this is how `pickups.ts`'s `PICKUP_BOOST_REFILL` reaches the sleigh without `pickups.ts` touching `SleighObject` internals.

### `src/hud.ts` changes

New DOM nodes and behavior, all still written only from `hud.ts`:

- Drop prompt + Drop_State: `actionButton` (owned by `hud.ts`, see existing header comment) gets a `hud-action--drop` class toggled by `runState.deliveryWindowActive`, which CSS pulses gold; a `hud-drop-prompt` text node is shown/hidden with the same flag.
- Racing stats gain `MULTIPLIER` and `DELIVERIES` readouts (same `readout()` helper pattern as `SPEED`/`TIME`/`COAL`).
- Invulnerability indicator: a `hud-invuln` node shown while `runState.invulnerableRemaining > 0`.
- Game-over panel gains `SCORE`, `MAX MULTIPLIER`, a new-high-score indicator (`runState.score > <high score before this run>`, so `state.ts` must keep the pre-run high score around momentarily — `finishRun` already computes this comparison; HUD derives "is new" by comparing `runState.score === runState.highScore && runState.score > 0` combined with a `runState.highScoreBeaten` boolean set once in `finishRun`), and the `NICE_Line` text node set from `formatNiceLine(runState.deliveryCount)` (new pure helper, same style as `formatTime`).
- Mute_Toggle: a corner button created in `createHud`, wired to call an `onMuteToggle` callback passed in by `main.ts` (mirrors the existing `onAction` wiring), displaying "SOUND: ON"/"SOUND: OFF" text driven by a `muted` boolean read each `update` from a new `HudHandle.audioMuted` field that `main.ts` keeps in sync (HUD does not import `audio.ts`, keeping module independence per Requirement 7.4 — `main.ts` is the wiring layer, same role it already plays for `createSleigh`/`createTrack`/`createHud`).

### `src/main.ts` changes

Wires `createPickups`, `createObstacles`, `createAudioState` alongside the existing `createSleigh`/`createTrack`/`createHud` calls, adds them to `deps`, and wires the Mute_Toggle callback and the First_Interaction listener (`unlock(audioState)` on the first `pointerdown`/`keydown`, removed after firing once).

### `.kiro/steering/structure.md` update

The module list already includes `pickups.ts`, `obstacles.ts`, and `audio.ts` with matching descriptions, so no change is needed there for Requirement 7.8.

## Data Models

Longitudinal placement for chimneys, pickups, and obstacles all share one shape and one generation pattern, reusing `createSeededRng` from `track.ts` (exported for reuse, no duplicate PRNG implementation):

```typescript
interface PlacedEntity {
  trackDistance: number; // position along the track's longitudinal axis
  lane: number;           // Lane_Offset, or chimney Chimney_Side (-1 | 1)
}
```

Entities are generated once at run/track creation by stepping a seeded RNG forward by a config-defined spacing plus jitter, exactly as `track.ts` does for scenery variants — this keeps the three new generators structurally consistent with the existing codebase idiom instead of introducing a new placement algorithm.

## Error Handling

- `audio.ts`: `AudioContext` construction and `resume()` are wrapped in `try/catch`; any failure leaves `ctx: null` and all subsequent `update` calls are no-ops (Requirement 6.5). No error is thrown or logged to avoid noisy consoles (Requirement 7.10).
- `computeScore`: non-finite inputs anywhere in the formula short-circuit to `0` via the existing `Number.isFinite(raw)` guard, now also covering `deliveryPickupScore` (Requirement 4.5).
- Collision/placement math never divides by a config constant that could be zero in normal operation; no new runtime guards beyond the existing load-time config assertions are needed, but new load-time guards are added for ranges that must hold (e.g. `ICE_STEERING_FACTOR` in `(0, 1)`, `MULTIPLIER_MAX >= 1`), matching the existing guard style at the bottom of `config.ts`.

## Testing Strategy

Unit tests cover specific examples and edge cases per module (e.g. `pickups.test.ts`, `obstacles.test.ts`, `audio.test.ts`, extending `state.test.ts` and `sleigh.test.ts`), following the existing `tests/unit/` layout. Property tests, one file per property under `tests/properties/`, extend the existing `property01.test.ts`...`property38.test.ts` sequence (continuing from `property39.test.ts`), each tagged `Feature: sleighline-game-systems, Property N: <title>` and run at 100+ iterations with `fast-check` (already used by the existing property suite).

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Seeded placement is deterministic

For any seed and any entity count, generating chimneys, pickups, or obstacles twice from the same seed produces identical sequences of `trackDistance`/`lane` (or `side`) values.

**Validates: Requirements 1.1, 2.1, 3.1**

### Property 2: Every placed chimney has a marker

For all generated chimney sets, every `Chimney` has a non-null associated marker object, and the number of markers equals the number of chimneys.

**Validates: Requirements 1.2**

### Property 3: Delivery window predicate matches its definition

For any `trackDistance`, `laneOffset`, and set of chimneys, `deliveryWindowActive` returns `true` if and only if at least one undelivered chimney satisfies: longitudinal distance to the sleigh is at most `DELIVERY_WINDOW_HALF_LENGTH`, the lane offset's sign matches the chimney's side, and the lane offset's absolute value is at least `DELIVERY_LATERAL_THRESHOLD`.

**Validates: Requirements 1.3**

### Property 4: ACTION routes to exactly one of Drop or boost

For any `RunState` and `SleighObject` with `cooldown === 0`, when ACTION is pressed: if `deliveryWindowActive` is true, the sleigh's speed/needle/perfectCount/weakCount/overheatCount are left unchanged and `pendingDrop` becomes true; if `deliveryWindowActive` is false, `pendingDrop` stays false and the existing boost behavior (speed/needle/count changes) occurs exactly as it did before this feature.

**Validates: Requirements 1.4, 1.7**

### Property 5: Drop delivers only the nearest satisfying chimney

For any sleigh position and any set of undelivered chimneys where two or more satisfy the delivery window simultaneously, a single Drop marks delivered only the chimney with the smallest absolute longitudinal distance to the sleigh; all others remain undelivered.

**Validates: Requirements 1.5, 1.8**

### Property 6: Drop starts the drop cooldown

For any Drop event, `sleigh.cooldown` equals `DROP_BOOST_COOLDOWN` immediately afterward.

**Validates: Requirements 1.6**

### Property 7: Each chimney delivers at most once

For any chimney and any sequence of Drops occurring while that chimney's delivery window remains satisfied, the chimney's `delivered` flag transitions from `false` to `true` exactly once, and the delivery count increases by exactly 1 total for that chimney across the sequence.

**Validates: Requirements 1.9**

### Property 8: HUD drop state mirrors Delivery_Window_Active

For any `RunState.deliveryWindowActive` boolean, the HUD's drop prompt visibility and the action button's Drop_State class are both `true`/present if and only if the flag is `true`.

**Validates: Requirements 1.10, 1.11, 1.12**

### Property 9: Present-fall animation progresses and terminates

For any Drop event starting the present-fall animation and any sequence of `dt` ticks summing to at least `PRESENT_FALL_DURATION`, the animation's elapsed time is monotonically non-decreasing, its normalized progress is clamped to `[0, 1]`, and the animation becomes inactive once elapsed time reaches `PRESENT_FALL_DURATION`.

**Validates: Requirements 1.13**

### Property 10: Pickup collection is radius-gated and single-use

For any sleigh position and any uncollected pickup, the pickup becomes collected on an update if and only if the distance between the sleigh and the pickup is at most `PICKUP_COLLECT_RADIUS`; once collected, it is never collected again and no longer satisfies the radius check.

**Validates: Requirements 2.2**

### Property 11: Collecting a pickup applies all of its effects together

For any pre-collection `RunState` and any pickup kind, collecting it: adds `SCORE_BELL * multiplier` (bell) or `SCORE_CANDY_CANE * multiplier` (candy cane) to `deliveryPickupScore`; increases `multiplier` by 1, clamped to `MULTIPLIER_MAX`; adds `PICKUP_BOOST_REFILL` to the pending boost refill; and sets the frame's event candidate to `'pickup'`.

**Validates: Requirements 2.3, 2.4, 2.5, 2.6, 2.7**

### Property 12: Delivery scoring is multiplier-scaled and multiplier-neutral

For any `RunState` and Delivery event, the delivery adds `SCORE_DELIVERY * multiplier` to `deliveryPickupScore`, and the `multiplier` value after the Delivery equals the `multiplier` value before it.

**Validates: Requirements 2.8, 2.9**

### Property 13: Drone collision applies all of its effects together, gated by invulnerability

For any `RunState` with `invulnerableRemaining === 0` and a drone collision, the update resets `multiplier` to 1, reduces `speed` by `DRONE_SPEED_LOSS` floored at `SLEIGH_MIN_SPEED`, sets `invulnerableRemaining` to `INVULNERABILITY_DURATION`, sets `shakeRemaining` to `SHAKE_DURATION`, and sets the frame's event candidate to `'drone'`. For any `RunState` with `invulnerableRemaining > 0`, the same collision leaves `multiplier`, `speed`, and the event candidate unchanged.

**Validates: Requirements 3.2, 3.5**

### Property 14: Ice steering factor is independent of score, speed, and invulnerability

For any lane offset, track distance, and ice-patch set, the computed steering factor is `ICE_STEERING_FACTOR` while the sleigh is on an ice patch and `1` otherwise, regardless of `invulnerableRemaining`; applying this factor never changes `multiplier`, `speed`, `deliveryPickupScore`, or `lastEvent`.

**Validates: Requirements 3.3, 3.4, 3.6**

### Property 15: Invulnerability indicator mirrors remaining time

For any `RunState.invulnerableRemaining` value, the HUD's invulnerability indicator is visible if and only if the value is greater than 0.

**Validates: Requirements 3.7**

### Property 16: Invulnerability counts down to exactly inactive

For any starting `invulnerableRemaining` and any sequence of `dt` ticks summing to at least that value, `invulnerableRemaining` decreases monotonically, never goes below 0, and reaches exactly 0 (inactive) once total elapsed time reaches the starting value.

**Validates: Requirements 3.8**

### Property 17: Screen shake is bounded during its duration and resets after

For any Screen_Shake trigger and any elapsed time `t`, the shake offset magnitude is at most `SHAKE_MAGNITUDE` while `t < SHAKE_DURATION`, and the offset is exactly 0 once `t >= SHAKE_DURATION`.

**Validates: Requirements 3.9, 3.10**

### Property 18: computeScore formula holds for all finite inputs and non-finite inputs yield 0

For any finite `distanceTraveled`, `perfectCount`, `coal`, and `deliveryPickupScore`, `computeScore` returns `max(0, round(round(distanceTraveled) + perfectCount * SCORE_PERFECT_BONUS + deliveryPickupScore - coal * SCORE_COAL_PENALTY))`, which is always a non-negative integer. For any input set where at least one field is non-finite (`NaN` or `Infinity`), `computeScore` returns `0`.

**Validates: Requirements 4.1, 4.2, 4.3, 4.5**

### Property 19: computeScore is backward compatible with the three-field call

For any finite `distanceTraveled`, `perfectCount`, and `coal`, calling `computeScore` without `deliveryPickupScore` returns the same value as calling it with `deliveryPickupScore` set to `0`.

**Validates: Requirements 4.6**

### Property 20: Starting a run resets all new gameplay state

For any prior `RunState` and `PickupsState`/`ObstaclesState` in any reachable configuration, starting a new run sets `multiplier` to 1, `deliveryPickupScore` to 0, `deliveryCount` to 0, `invulnerableRemaining` to 0, and every chimney/pickup/drone/ice-patch back to its undelivered/uncollected initial state.

**Validates: Requirements 4.4**

### Property 21: High score persists the larger value

For any current stored high score and any finished run's score, the high score after the run equals the maximum of the two, and is persisted whenever the run's score is the strictly larger value.

**Validates: Requirements 4.7**

### Property 22: List timer counts down only while racing

For any `RunState` with `phase === 'racing'` and any `dt >= 0`, `timeRemaining` after the update equals `timeRemaining` before minus `dt`. For any `RunState` with `phase !== 'racing'`, `timeRemaining` is unchanged by the gameplay modules.

**Validates: Requirements 5.1**

### Property 23: Timer expiry ends the run and freezes gameplay state

For any `RunState` with `phase === 'racing'` and `timeRemaining <= 0` after decrementing, the phase becomes `'done'`, `score` is set to `computeScore(runState)`, and a further update call leaves `deliveryPickupScore`, `multiplier`, `deliveryCount`, and all chimney/pickup/obstacle states unchanged.

**Validates: Requirements 5.2**

### Property 24: Game-over HUD reflects final run statistics

For any `RunState` with `phase === 'done'`, the HUD's displayed score, high score, delivery count, and maximum multiplier reached each equal the corresponding `RunState` field's value.

**Validates: Requirements 5.3**

### Property 25: New-high-score indicator matches the comparison

For any finished run's score and the high score stored immediately before that run, the HUD's new-high-score indicator is shown if and only if the finished run's score is strictly greater than the prior high score.

**Validates: Requirements 5.4**

### Property 26: Restart lockout gates the menu transition

For any `RunState` with `phase === 'done'`, if `clock - doneAt < RESTART_LOCKOUT`, an ACTION press leaves `phase` as `'done'`. If `clock - doneAt >= RESTART_LOCKOUT`, an ACTION press changes `phase` to `'menu'`.

**Validates: Requirements 5.5, 5.6**

### Property 27: Racing HUD reflects multiplier, delivery count, and timer

For any `RunState` with `phase === 'racing'`, the HUD's displayed multiplier, delivery count, and timer each equal the corresponding `RunState` field's value (timer formatted as in the existing `formatTime`).

**Validates: Requirements 5.7**

### Property 28: NICE_Line text follows the delivery threshold

For any final delivery count, the HUD's NICE_Line text is `'NAUGHTY — and proud'` if the delivery count is at least `NICE_DELIVERY_THRESHOLD`, and `'PENDING'` otherwise.

**Validates: Requirements 5.8**

### Property 29: lastEvent is single-valued and priority-ordered

For any combination of event conditions (drone collision, overheat, delivery, perfect boost, pickup collection) occurring within the same frame, `RunState.lastEvent` after the frame is exactly one of `'perfect' | 'overheat' | 'pickup' | 'delivery' | 'drone' | null`, and equals the highest-priority occurring event in the order `drone > overheat > delivery > perfect > pickup`, or `null` when none occurred.

**Validates: Requirements 5.10, 5.11**

### Property 30: Each event type resolves to distinct, bounded sound parameters

For any of the five event types (`perfect`, `overheat`, `pickup`, `delivery`, `drone`), `soundParamsFor` returns a defined parameter set with `duration <= AUDIO_MAX_SOUND_DURATION`, and no two event types resolve to identical `{frequency, type}` pairs.

**Validates: Requirements 6.2, 6.6**

### Property 31: No audio plays before First_Interaction

For any sequence of `update` calls on an `AudioState` where `unlocked` is `false`, no `AudioContext` is created and no sound is scheduled, regardless of `RunState.lastEvent` values in that sequence.

**Validates: Requirements 6.4**

### Property 32: No gameplay sounds outside the racing phase

For any `RunState` with `phase !== 'racing'` and any non-null `lastEvent`, `audio.update` schedules no sound.

**Validates: Requirements 6.7**

### Property 33: Mute toggle flips state and HUD reflects it

For any current mute state, activating the Mute_Toggle sets the mute state to its logical negation, and the HUD's displayed mute indicator matches the new state. Toggling twice returns to the original state.

**Validates: Requirements 6.10**

### Property 34: Muted audio plays no sound

For any `AudioState` with `muted === true` and any non-null `lastEvent` during the racing phase, `audio.update` schedules no sound.

**Validates: Requirements 6.11**

### Property 35: Gameplay update order is fixed

For any `RunState` and deps, a single `update` call invokes the module update functions in the order: sleigh, pickups, obstacles, audio, track, hud.

**Validates: Requirements 7.5**
