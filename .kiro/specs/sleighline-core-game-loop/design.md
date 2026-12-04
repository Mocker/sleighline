# Design Document

## Overview

This design implements the SLEIGHLINE core scaffold and game loop: a Vite + TypeScript + Three.js static site with a unified input layer, a GLTF-loaded sleigh, an endless recycled track, a sweeping dash needle with Perfect Boost / Weak Boost / Overheat outcomes, a DOM HUD, and a menu → racing → done state machine. It covers Requirements 1–12 of `requirements.md`. Chimney deliveries, pickups, obstacles, the rhythm multiplier, and audio are out of scope and are not referenced by any module here.

The design follows `structure.md` exactly: one module per listed responsibility, `state.ts` owning run flow, gameplay modules exposing `update(dt, state)` and never reaching into each other's internals, and `hud.ts` as the sole writer of DOM HUD elements. All tuning values live in `config.ts` as SCREAMING_SNAKE_CASE constants (Requirement 2).

## Research summary

- **GLTF loading**: Three.js ships `GLTFLoader` as an addon, imported as `import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'` (the maintained alias for `three/examples/jsm/loaders/GLTFLoader.js`). No Draco/Meshopt decoders are needed since `sleigh.glb` is a single uncompressed mesh asset. [Three.js GLTFLoader docs](https://threejs.org/docs/pages/GLTFLoader.html)
- **Property-based testing**: `fast-check` is the standard PBT library for TypeScript/JavaScript, is test-runner agnostic, and integrates directly with Vitest with no special setup. It supports seeded replay and shrinking, which keeps failing-case debugging tractable. [fast-check.dev](https://fast-check.dev/)
- **Frame-independent motion (Req 6.6)**: multiplying rates by `dt` each frame (semi-implicit Euler) is standard for arcade-style movement and is accurate enough at the 1% tolerance the requirement allows, without needing fixed-timestep integration.
- **Bounding-box normalization**: Three.js `Box3.setFromObject()` plus `Box3.getSize()` / `getCenter()` give the scale factor and the translation needed to center a loaded GLTF scene and drop it to the ground plane, which is the standard pattern for normalizing third-party models of unknown origin scale/pivot.

## Architecture

```mermaid
flowchart TD
    Main[main.ts<br/>loop, renderer, camera] --> Input[input.ts]
    Main --> State[state.ts]
    State --> Sleigh[sleigh.ts]
    State --> Track[track.ts]
    State --> HUD[hud.ts]
    Input -.read by.-> Sleigh
    Input -.read by.-> State
    Sleigh -.Run_State.-> HUD
    Track -.Run_State.-> HUD
    State -.Run_State.-> HUD
    Config[config.ts] -.constants.-> Sleigh
    Config -.constants.-> Track
    Config -.constants.-> HUD
    Config -.constants.-> State
    Config -.constants.-> Main
    Config -.constants.-> Input
```

- **main.ts** owns the renderer, scene, camera, and the `requestAnimationFrame` loop. It computes `Frame_Delta`, clamps it, and calls `update(dt, state)` on `state.ts` in a fixed order. It also owns camera placement (Requirement 11) since no module in `structure.md` owns the camera and the camera is tightly coupled to renderer/scene setup already placed in `main.ts` by `requirements.md`'s steering consistency note.
- **state.ts** is the single orchestrator of gameplay modules. It holds `Run_State`, drives the `Phase` transitions, and calls `sleigh.update`, `track.update`, `hud.update` in that fixed order every frame. No gameplay module calls another gameplay module directly.
- **input.ts** is the only module reading DOM events (keyboard, pointer, touch) and exposes a plain object `{ steer: number, action: boolean }` via a `getInput()`-style accessor. It is a passive data source; it does not import `state.ts` or any gameplay module.
- **sleigh.ts** owns the `Sleigh` object: position, speed, bank angle, Needle, boost/overheat classification, and the GLTF loader/normalizer (`Sleigh_Loader`).
- **track.ts** owns the fixed pool of `Segment` objects, recycling, and scenery placement.
- **hud.ts** owns all DOM HUD writes: gauge, speed, timer, coal, flashes, menu/game-over panels, and the on-screen ACTION button (which forwards pointer events into `input.ts` through the same unified input surface, not through a separate code path).
- **config.ts** has no logic, only constants.

### Fixed update order

`state.ts.update(dt)` calls, every frame, in this order:
1. `sleigh.update(dt, runState, input)` — movement, needle sweep, boost/overheat resolution
2. `track.update(dt, runState)` — segment recycling relative to the sleigh's new position
3. `hud.update(dt, runState)` — DOM refresh from the resulting `Run_State`

This order guarantees the HUD always reads the frame's final state, and the track always recycles against the frame's final sleigh position.

## Components and Interfaces

### `config.ts`

Exports only constants. No functions, no mutable state. Groups (comment-separated, still one file):

```ts
// Rendering / performance
export const PIXEL_RATIO_CAP = 2;
export const MAX_FRAME_DELTA = 1 / 20; // seconds
export const SHADOW_MAP_SIZE = 512;

// Sleigh movement
export const SLEIGH_ACCELERATION = ...;
export const SLEIGH_MIN_SPEED = ...;
export const SLEIGH_BASE_SPEED = ...;
export const SLEIGH_MAX_SPEED = ...;
export const STEER_SPEED = ...;
export const LANE_HALF_WIDTH = ...;
export const SLEIGH_MAX_BANK = ...; // radians

// Sleigh model normalization
export const SLEIGH_LENGTH = ...;
export const SLEIGH_FORWARD_AXIS: 'x' | 'y' | 'z' = 'z';
export const SLEIGH_YAW_OFFSET = ...; // radians
export const SLEIGH_TRIM = { runner, sideStrip, lantern, cyanStrip, lanternMaterial, cyanMaterial }; // all dimensions in config
export const SLEIGH_MATERIAL = { gold: {...}, red: {...} };
export const FALLBACK_SLEIGH = { bodyWidth, bodyHeight, bodyY, ... };

// Needle / boost
export const NEEDLE_SWEEP_RATE = ...; // units per second, 0..1 range
export const SWEET_SPOT_MIN = ...;
export const SWEET_SPOT_MAX = ...;
export const PERFECT_BOOST_GAIN = ...;
export const WEAK_BOOST_GAIN = ...;
export const OVERHEAT_SPEED_LOSS = ...;
export const OVERHEAT_COAL_PENALTY = ...;
export const BOOST_COOLDOWN = ...; // seconds
export const BOOST_OVERSHOOT = ...;
export const BOOST_DECAY_RATE = ...;

// Track
export const SEGMENT_LENGTH = ...;
export const SEGMENT_COUNT = ...;
export const SEGMENT_RECYCLE_DISTANCE = ...;
export const SCENERY_SEED = ...;
export const MENU_SCROLL_SPEED = ...;

// Colors
export const COLOR_GOLD = ...;
export const COLOR_NEON = ...;
export const COLOR_RED = ...;
export const COLOR_NIGHT_SKY = ...;

// Run / HUD
export const RUN_DURATION = ...; // seconds, 120..180
export const RESTART_LOCKOUT = ...; // seconds
export const HUD_FLASH_DURATION = ...; // seconds
export const HIGH_SCORE_STORAGE_KEY = ...;

// Camera
export const CAMERA_BACK = ...;
export const CAMERA_HEIGHT = ...;
export const CAMERA_LOOK_AHEAD = ...;
export const CAMERA_FOLLOW_LERP = ...;
export const CAMERA_FOV_MAX = ...;
export const CAMERA_FOV_MIN = ...;
export const MENU_CAMERA_POSE = { position: ..., lookAt: ... };
```

`SWEET_SPOT_MIN < SWEET_SPOT_MAX < 1` and `120 <= RUN_DURATION <= 180` are asserted once at module load with a thrown error if violated, so a bad tuning edit fails loudly instead of producing silent gameplay drift (supports Requirement 2.2–2.3 as a runtime guard rather than only a convention).

### `input.ts`

```ts
export interface InputState {
  readonly steer: number;   // -1..1
  readonly action: boolean; // true for exactly one frame per press
}

export function initInput(canvas: HTMLCanvasElement, actionButton: HTMLElement): void;
export function getInput(): InputState;
export function consumeAction(): boolean; // reads and clears the one-frame action edge
```

Internally tracks key state for A/Left and D/Right, a pointer-based steer value from either mouse move or active touch drag over the canvas, and an edge-triggered `action` latch set by Space `keydown`, canvas pointer press interpreted as ACTION... 

Resolution of the "ACTION vs steer" ambiguity on touch: per Requirement 3.6 and 3.7, a touch drag on the canvas always drives `steer`; ACTION is only ever triggered by the dedicated on-screen button element (`actionButton`) or the Space key, never by a bare canvas tap. This keeps the touch mapping unambiguous and matches `tech.md`'s two-input contract.

`steer` from keyboard and `steer` from pointer are not summed; the most recently changed source wins, read each frame as: if any left/right key is held, keyboard controls `steer`; otherwise the last pointer/touch offset controls it. This avoids conflicting inputs fighting each other (Requirement 3.4 covers the keyboard-only case explicitly; this rule extends it consistently without being asked to sum unrelated input modes).

`window.blur` resets `steer` to 0 and clears all held keys and the pointer-drag origin (Requirement 3.9).

`initInput` sets `canvas.style.touchAction = 'none'` (Requirement 3.10).

### `sleigh.ts`

```ts
export interface SleighObject {
  readonly group: THREE.Group;      // root node added to the scene by main.ts
  position: number;                 // lateral offset, -LANE_HALF_WIDTH..LANE_HALF_WIDTH
  speed: number;
  needle: number;                   // 0..1
  bank: number;                     // radians, derived from steer
  cooldown: number;                 // seconds remaining before next ACTION is honored
}

export function createSleigh(scene: THREE.Scene): SleighObject;
export function update(dt: number, runState: RunState, input: InputState, sleigh: SleighObject): void;
export function classifyNeedle(needle: number): 'weak' | 'perfect' | 'overheat';
```

`classifyNeedle` is a pure function: `needle < SWEET_SPOT_MIN → 'weak'`, `SWEET_SPOT_MIN <= needle <= SWEET_SPOT_MAX → 'perfect'`, `needle > SWEET_SPOT_MAX → 'overheat'`. Pulling this out as a standalone pure function (rather than inlining the branch) is what makes Requirement 7.8 directly testable and is the unit the property tests target.

`Sleigh_Loader` is a sub-component inside `sleigh.ts` (per the requirements' steering-consistency note), exposed only internally as:

```ts
async function loadSleighModel(): Promise<THREE.Object3D>; // used by createSleigh
```

Loader steps, run once at `createSleigh` time:
1. `new GLTFLoader().loadAsync('sleigh.glb')` (path resolved relative to site base per Requirement 12.2, via Vite's `import.meta.env.BASE_URL`).
2. Compute `Box3.setFromObject(scene)`; derive `scale = SLEIGH_LENGTH / size[SLEIGH_FORWARD_AXIS]`; apply uniform scale.
3. Recompute the box post-scale; translate the model so the box center's X/Z sit at local origin and the box's minimum Y sits at `y = 0`.
4. Rotate about Y by `SLEIGH_YAW_OFFSET` so the forward axis faces `+Z` (the track's forward direction).
5. Walk all meshes; the loaded mesh is the red body, so every mesh gets the single shared red `MeshStandardMaterial` (`COLOR_RED`, `SLEIGH_MATERIAL.red`). No mesh-name matching is used. Then add procedural trim as child geometry sized and positioned from `SLEIGH_TRIM` (all dimensions in config): 2 gold runner rails, gold side strips, 2 emissive gold lanterns, and emissive cyan side strips. This uses a fixed set of 4 shared material instances: red, gold (`SLEIGH_MATERIAL.gold`), emissive gold lantern, and emissive cyan.
6. On any rejection from step 1, catch it, log one `console.warn`, and return a procedural fallback: a small group of shared-geometry boxes sized from `FALLBACK_SLEIGH` and scaled to `SLEIGH_LENGTH`, with the same `SLEIGH_TRIM` child geometry and the same 4 shared materials.

This satisfies Requirement 4.1–4.8. Requirement 4.9 (the `ASSETS.md` ledger row and the 2 MB file size) is a repo/content deliverable, not code; it is tracked as a task, not a design component, and is verified by an integration-style checklist item in Testing Strategy.

`update()` steps each frame while `runState.phase === 'racing'`:
1. Clamp `speed = min(speed + SLEIGH_ACCELERATION * dt, SLEIGH_MAX_SPEED + BOOST_OVERSHOOT)`, then if `speed > SLEIGH_MAX_SPEED`, decay toward `SLEIGH_MAX_SPEED` at `BOOST_DECAY_RATE * dt` (so acceleration and boost decay compose through one clamp path, not two).
2. `position = clamp(position + input.steer * STEER_SPEED * dt, -LANE_HALF_WIDTH, LANE_HALF_WIDTH)`.
3. `bank = (position reached a limit ? hold : ) input.steer * SLEIGH_MAX_BANK`, applied to `group.rotation.z`.
4. `needle = (needle + NEEDLE_SWEEP_RATE * dt) % 1`.
5. `cooldown = max(0, cooldown - dt)`.
6. If `cooldown === 0 && consumeAction()`: classify `needle`, apply the matching gain/loss and `runState` event/coal update, reset `needle = 0`, set `cooldown = BOOST_COOLDOWN`.

While `runState.phase !== 'racing'`, `update()` returns immediately without touching speed, needle, or cooldown (Requirement 7.9); `track.ts` still scrolls visuals independently via `MENU_SCROLL_SPEED` (Requirement 9.8), which is a Track concern, not a Sleigh concern.

### `track.ts`

```ts
export interface TrackState {
  readonly segments: Segment[]; // fixed-length pool, SEGMENT_COUNT
}
interface Segment {
  readonly group: THREE.Group;      // road + edge lines + scenery, built once
  zOffset: number;                  // world Z of this segment's near edge
  sceneryVariant: number;           // index into a seeded sequence, reused on recycle
}

export function createTrack(scene: THREE.Scene): TrackState;
export function update(dt: number, runState: RunState, track: TrackState): void;
```

All `SEGMENT_COUNT` segments and their scenery meshes/materials are built once in `createTrack`, reused for the run's lifetime — satisfying "without creating or disposing of any geometry or material" (Requirement 5.2) and the no-per-frame-allocation budget (Requirement 10.6). Recycling a segment only mutates `zOffset` and re-indexes `sceneryVariant` from a seeded PRNG sequence (seeded by `SCENERY_SEED`, so the same run looks the same every time, which also makes recycling deterministic and testable).

`update()` advances each segment's effective distance behind the sleigh (using the sleigh's forward-distance-traveled, read from `runState`, not from `sleigh.ts` directly — `state.ts` copies the sleigh's traveled distance into `Run_State` each frame, keeping `track.ts` and `sleigh.ts` decoupled per the structure.md rule). Any segment whose far edge is more than `SEGMENT_RECYCLE_DISTANCE` behind is moved to `zOffset = (farthest existing zOffset) + SEGMENT_LENGTH`. While `phase` is `racing`, the loop additionally advances a virtual scroll by the sleigh's actual forward speed; while `phase` is `menu` or `done`, it advances scroll by `MENU_SCROLL_SPEED` instead (Requirement 9.8), independent of the sleigh.

Fog (`THREE.Fog` with `COLOR_NIGHT_SKY`) and scene background are set once in `createTrack` (Requirement 5.5); this is static renderer state, not a per-frame cost.

### `hud.ts`

```ts
export function createHud(root: HTMLElement, onAction: () => void): HudHandle;
export function update(dt: number, runState: RunState, hud: HudHandle): void;
```

`HudHandle` holds references to the DOM nodes it owns (gauge needle element, speed text node, timer text node, coal text node, flash banner, menu panel, game-over panel, action button) created once in `createHud`. `update()` writes to `textContent`/transform styles only when the backing value changed since the last call (cached on `HudHandle`), satisfying Requirement 8.8 and 10.6 for the HUD's slice of the no-allocation budget. The gauge is a fixed set of DOM/SVG or canvas-2D elements sized once; each frame only a rotation/position transform is updated.

The on-screen ACTION button's `pointerdown` handler calls the `onAction` callback supplied by `main.ts`, which forwards into `input.ts`'s action latch — the button is wired through the same `InputState.action` edge as Space, not a second code path (Requirement 3.7, 8.6).

### `state.ts`

```ts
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
  doneAt: number;        // seconds-since-run-start timestamp when `done` was entered
  highScore: number;
  lastEvent: 'perfect' | 'overheat' | null; // single-frame flag for HUD flashes
}

export function createRunState(): RunState;
export function update(dt: number, runState: RunState, deps: { sleigh: SleighObject; track: TrackState; hud: HudHandle; input: InputState }): void;
```

Phase transitions, all inside `state.ts.update`:
- `menu` → `racing`: on `consumeAction()` while `phase === 'menu'`. Resets `distanceTraveled`, counts, coal, `needle`, sets `speed = SLEIGH_BASE_SPEED`, `timeRemaining = RUN_DURATION`.
- `racing` → `done`: when `timeRemaining <= 0`. Computes final score, compares to `highScore`, persists via a try/catch-wrapped `localStorage.setItem` under `HIGH_SCORE_STORAGE_KEY` only if the new score is higher; any thrown error is swallowed with no `console.error` (Requirement 9.7). Records `doneAt`.
- `done` → `menu`: on `consumeAction()` once `(now - doneAt) >= RESTART_LOCKOUT`.

`state.ts` is the only module that calls `sleigh.update`, `track.update`, `hud.update`, in that order, and the only module that calls `consumeAction()` for phase-transition purposes (`sleigh.ts` calls it separately for in-race boost, which is fine since it is idempotent per frame — `consumeAction()` clears the latch on first read each frame, so whichever module runs first in the fixed order consumes it; since `sleigh.update` only acts on it while `phase === 'racing'`, and `state.ts`'s own transition checks only apply while `phase` is `menu` or `done`, the two consumers are mutually exclusive per frame and never race).

### `main.ts`

```ts
function animate(now: number): void; // requestAnimationFrame callback
```

Responsibilities: create `WebGLRenderer` (pixel ratio capped at `PIXEL_RATIO_CAP`), create `Scene`/`PerspectiveCamera`, call `createSleigh`, `createTrack`, `createHud`, `createRunState`, `initInput`; run the `requestAnimationFrame` loop computing and clamping `dt` to `MAX_FRAME_DELTA`; call `state.update(dt, runState, { sleigh, track, hud, input })`; position the camera per Requirement 11 after `state.update` returns (reading the now-current `runState`/sleigh position); call `renderer.render(scene, camera)`; handle `resize` events; handle `visibilitychange` by tracking a `paused` flag and skipping both the `dt` computation (resetting the last-timestamp on resume so the hidden duration is never turned into a `dt`) and the render call while hidden.

Camera logic (Requirement 11), implemented as a small pure-ish helper called from `animate`:
- `racing`: position = sleigh position + `(0, CAMERA_HEIGHT, -CAMERA_BACK)` in sleigh-local forward terms; look-at = sleigh position + `(0, 0, CAMERA_LOOK_AHEAD)`; lateral camera X lerps toward sleigh X by `CAMERA_FOLLOW_LERP * dt` fraction of remaining distance each frame; FOV interpolates between `CAMERA_FOV_MIN` and `CAMERA_FOV_MAX` by `speed / (SLEIGH_MAX_SPEED + BOOST_OVERSHOOT)`.
- `menu`/`done`: camera snaps to `MENU_CAMERA_POSE` (position and look-at both fixed, no lerp), so judges see a composed shot rather than wherever racing last left the camera.

## Data Models

```mermaid
classDiagram
    class RunState {
      phase: Phase
      distanceTraveled: number
      speed: number
      needle: number
      perfectCount: number
      weakCount: number
      overheatCount: number
      coal: number
      timeRemaining: number
      doneAt: number
      highScore: number
      lastEvent: string|null
    }
    class SleighObject {
      group: Group
      position: number
      speed: number
      needle: number
      bank: number
      cooldown: number
    }
    class TrackState {
      segments: Segment[]
    }
    class Segment {
      group: Group
      zOffset: number
      sceneryVariant: number
    }
    class InputState {
      steer: number
      action: boolean
    }
    RunState --> SleighObject : mirrored each frame
    TrackState --> Segment : pool of SEGMENT_COUNT
```

`RunState` is the single cross-module data contract. `sleigh.ts` writes `speed`, `needle`, counts, and `coal` into it each frame; `track.ts` reads `distanceTraveled`/`speed`/`phase` and writes nothing back except implicitly through its own `TrackState`; `hud.ts` only reads `RunState`, never writes it. This one-way-mostly data flow (gameplay modules → `RunState` → HUD) is what keeps modules from reaching into each other's internals, satisfying the `structure.md` constraint and Requirement 9.9.

All of these types are plain data (no class methods beyond the module-level functions above), so no serialization format is introduced — the only persisted value is the single numeric high score written as a string under one `localStorage` key (Requirement 9.6), not a JSON blob, so there is no parse/round-trip surface to design for.

## Property-based testing assessment

This feature mixes pure, input-varying logic (needle classification, boost/overheat speed math, lateral clamping, frame-rate-independent displacement, segment recycling arithmetic) with Three.js rendering, DOM, GLTF loading, and `localStorage` — all of which are side-effecting or environment-dependent. PBT applies to the pure logic slice; the rendering/DOM/loader/storage slice is covered by unit and integration tests instead, per the "when NOT to use PBT" guidance. The prework below classifies every acceptance criterion accordingly before any properties are written.

### Property reflection

Before finalizing, the prework's testable-as-property items were reviewed for redundancy:

- **7.1 and 7.2** (needle sweep, and wraparound at 1) are the same update formula once expressed with modulo arithmetic — combined into **Property 9**.
- **8.4 and 8.5** (Perfect flash timing, Overheat flash timing) share one timing mechanism parametrized only by which event fired — combined into **Property 19**, generalized over event type.
- **10.1 and 10.2** (dt passed to updates, dt clamped to MAX_FRAME_DELTA) are two stages of one pipeline (raw delta → clamp) — combined into **Property 21**.
- **3.1 and 3.7** overlap on "action is true for exactly one frame": 3.1's property (Property 1) already covers the single-frame edge guarantee generically; 3.7's unique value is that *either* Space *or* the on-screen button produces that same edge, which Property 1 is written to cover by treating "a press" as either source rather than duplicating a second property.
- **6.2, 6.3, 6.4** (raw lateral delta, range clamp, hold-at-limit) are kept as two properties rather than three: the raw delta formula (**Property 6**) and a combined clamp-and-hold invariant (**Property 7**) that covers both "never leaves the range" and "holds at the limit until steered back," since 6.4 is the specific boundary case of the same clamping behavior 6.3 asserts generally.
- **7.3, 7.4, 7.5** (Perfect/Weak/Overheat effects) are kept distinct (**Properties 11–13**) because each applies a different gain/penalty formula with different side effects (coal vs. no coal, floor vs. no floor) — collapsing them would hide formula-specific bugs that only a formula-specific property would catch. **Property 10** (classifyNeedle, from 7.8) is kept separate since it is the pure partition function that 11–13 each build on, and testing it alone isolates boundary-threshold bugs from gain-amount bugs.
- Everything else in the prework's "yes - property" list targets a distinct mechanism (input mapping, model normalization, track pooling, run-state transitions, camera math) with no formula overlap with another item, so no further merges apply.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system—essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Action is a one-frame edge from either source

For any sequence of simulated frames in which ACTION is triggered by a Space `keydown`, by an on-screen button `pointerdown`, or held across multiple frames, `action` SHALL read `true` on exactly one frame read following each press and `false` on every other frame, regardless of which of the two sources triggered it or how many frames the underlying key/pointer stays down.

**Validates: Requirements 3.1, 3.7, 3.8**

### Property 2: Steer stays within range for any left/right key combination

For any combination of A, Left Arrow, D, and Right Arrow held simultaneously, `steer` SHALL be negative when only a left key is held, positive when only a right key is held, and exactly 0 when both a left key and a right key are held.

**Validates: Requirements 3.2, 3.3, 3.4**

### Property 3: Pointer steer is proportional and clamped

For any canvas width and any pointer X position (including positions outside the canvas bounds), the reported `steer` SHALL equal the horizontal offset from the canvas center divided by half the canvas width, clamped to the range -1 to 1.

**Validates: Requirements 3.5**

### Property 4: Touch drag steer is proportional and clamped

For any touch drag origin and any drag delta, the reported `steer` SHALL equal the horizontal drag offset scaled by the configured drag-to-steer ratio, clamped to the range -1 to 1.

**Validates: Requirements 3.6**

### Property 5: Window blur clears input state

For any prior combination of held keys, pointer/touch steer offset, and `steer` value, THE Input SHALL report `steer` as 0 and treat no key as held on the frame after the window loses focus.

**Validates: Requirements 3.9**

### Property 6: Model normalization fixes forward-axis length

For any loaded model geometry with any original bounding-box dimensions, after Sleigh_Loader normalization the bounding box's extent along `SLEIGH_FORWARD_AXIS` SHALL equal `SLEIGH_LENGTH`.

**Validates: Requirements 4.2**

### Property 7: Model normalization centers and grounds the model

For any loaded model geometry at any original position offset, after Sleigh_Loader normalization the bounding box's center SHALL sit at X=0, Z=0 and the bounding box's minimum Y SHALL sit at 0.

**Validates: Requirements 4.3**

### Property 8: Sleigh meshes use a fixed small set of shared materials

For any loaded model, after material assignment every body mesh SHALL reference the single shared red material, and the total count of distinct material instances used across the whole sleigh (body plus procedural trim) SHALL be exactly 4 shared instances (red, gold, emissive gold lantern, emissive cyan).

**Validates: Requirements 4.5, 4.6**

### Property 9: Track pool stays contiguous and within bounds while recycling

For any sequence of forward-distance advances applied to the Track, after each advance the pool SHALL contain exactly `SEGMENT_COUNT` segments placed contiguously ahead of the sleigh, the distance between the sleigh and the farthest segment edge SHALL be at least `(SEGMENT_COUNT - 2) * SEGMENT_LENGTH` while racing, and no segment's geometry or material object identity SHALL change across any recycle event.

**Validates: Requirements 5.1, 5.2, 5.3**

### Property 10: Scenery variant sequence is deterministic under a fixed seed

For any sequence of recycle events applied twice to two Track instances created with the same `SCENERY_SEED`, the resulting sequence of `sceneryVariant` values SHALL be identical, and each recycled segment SHALL reuse its own pre-existing scenery object references rather than new ones.

**Validates: Requirements 5.6**

### Property 11: Needle classification exactly partitions 0 to 1

For any needle value in the range 0 to 1, `classifyNeedle` SHALL return exactly one of `'weak'`, `'perfect'`, or `'overheat'`, using only `SWEET_SPOT_MIN` and `SWEET_SPOT_MAX` as the boundaries between them.

**Validates: Requirements 7.8**

### Property 12: Perfect Boost adds gain and resets the needle

For any speed and any needle value within the Sweet_Spot, firing ACTION SHALL add `PERFECT_BOOST_GAIN` to speed, reset the needle to 0, and report a Perfect_Boost event.

**Validates: Requirements 7.3**

### Property 13: Weak Boost adds gain and resets the needle

For any speed and any needle value below `SWEET_SPOT_MIN`, firing ACTION SHALL add `WEAK_BOOST_GAIN` to speed, reset the needle to 0, and report a Weak_Boost event.

**Validates: Requirements 7.4**

### Property 14: Overheat subtracts speed, floored, and adds coal

For any speed and any needle value above `SWEET_SPOT_MAX`, firing ACTION SHALL subtract `OVERHEAT_SPEED_LOSS` from speed without dropping it below `SLEIGH_MIN_SPEED`, add `OVERHEAT_COAL_PENALTY` to coal, reset the needle to 0, and report an Overheat event.

**Validates: Requirements 7.5**

### Property 15: Cooldown blocks repeated ACTION effects

For any boost or Overheat event, and any number of further ACTION presses within `BOOST_COOLDOWN` seconds of that event, none of those presses SHALL change speed, needle, or coal again until `BOOST_COOLDOWN` seconds have elapsed.

**Validates: Requirements 7.6**

### Property 16: Speed stays bounded and decays above the max

For any sequence of accelerations, boosts, and overheats applied over time, speed SHALL never fall below `SLEIGH_MIN_SPEED` or exceed `SLEIGH_MAX_SPEED + BOOST_OVERSHOOT`, and whenever speed is above `SLEIGH_MAX_SPEED`, each update SHALL decay it toward `SLEIGH_MAX_SPEED` at `BOOST_DECAY_RATE`.

**Validates: Requirements 7.7**

### Property 17: No boost or overheat effect outside racing

For any needle, speed, and coal state, and any ACTION press, while the phase is `menu` or `done`, calling the Sleigh update SHALL leave speed, needle, coal, and cooldown unchanged.

**Validates: Requirements 7.9**

### Property 18: Acceleration and needle sweep are frame-delta-linear and wrap correctly

For any starting speed, needle value, and Frame_Delta, while racing one update SHALL increase speed by `SLEIGH_ACCELERATION * dt` up to `SLEIGH_MAX_SPEED`, and SHALL advance the needle by `NEEDLE_SWEEP_RATE * dt` modulo 1 so that a needle that would reach or exceed 1 wraps back into the 0 to 1 range and continues sweeping.

**Validates: Requirements 6.1, 7.1, 7.2**

### Property 19: Lateral displacement and bank are proportional to steer and dt

For any starting lateral position, any `steer` in -1 to 1, and any Frame_Delta, one update SHALL move the lateral position by `steer * STEER_SPEED * dt` before clamping, and SHALL set the bank angle to `steer * SLEIGH_MAX_BANK`.

**Validates: Requirements 6.2, 6.5**

### Property 20: Lateral position stays in range and holds at the limit

For any sequence of `steer` values and Frame_Delta values, the lateral position SHALL never leave the range -`LANE_HALF_WIDTH` to `LANE_HALF_WIDTH`, and once it reaches a limit, it SHALL remain at that limit for as long as `steer` continues to point past it, moving away from the limit only once `steer` points back toward center.

**Validates: Requirements 6.3, 6.4**

### Property 21: Displacement is frame-rate independent

For any total elapsed time and any constant `steer` and acceleration inputs, simulating the Sleigh with many small Frame_Delta steps SHALL produce a total lateral and forward displacement within 1 percent of simulating the same total elapsed time with few large Frame_Delta steps.

**Validates: Requirements 6.6**

### Property 22: Timer formatting is correct for any remaining time

For any non-negative `timeRemaining` value, the HUD's time formatter SHALL render it as minutes and seconds consistent with `floor(timeRemaining / 60)` minutes and `floor(timeRemaining % 60)` seconds.

**Validates: Requirements 8.2**

### Property 23: Event flashes last exactly the configured duration

For any point in time at which a Perfect_Boost or Overheat event occurs, the HUD SHALL show that event's flash continuously for `HUD_FLASH_DURATION` seconds after the event and SHALL hide it once that duration has elapsed, regardless of which of the two event types fired.

**Validates: Requirements 8.4, 8.5**

### Property 24: Entering racing resets Run_State regardless of prior values

For any prior `Run_State` values (distance, counts, coal, needle, speed), firing ACTION from the `menu` phase SHALL transition to `racing` with distance, counts, and coal reset to zero, and `timeRemaining` set to the Config run duration.

**Validates: Requirements 9.2**

### Property 25: Timer counts down linearly while racing

For any starting `timeRemaining` and any Frame_Delta, while racing one update SHALL set `timeRemaining` to the previous value minus `dt`.

**Validates: Requirements 9.3**

### Property 26: Timer reaching zero ends the run with a consistent summary

For any `Run_State` values at the moment `timeRemaining` reaches 0, the phase SHALL become `done`, and the game-over summary displayed SHALL show the distance, Perfect_Boost count, and coal count exactly as they stood in `Run_State` at that moment.

**Validates: Requirements 9.4**

### Property 27: Restart is locked out until the configured duration elapses

For any elapsed time since entering the `done` phase, firing ACTION SHALL return the phase to `menu` only when the elapsed time is at least `RESTART_LOCKOUT` seconds, and SHALL leave the phase unchanged otherwise.

**Validates: Requirements 9.5**

### Property 28: High score storage keeps the maximum

For any pair of a previously stored high score and a newly completed run score, the value stored after the run ends SHALL equal the maximum of the two.

**Validates: Requirements 9.6**

### Property 29: Storage failure does not interrupt the run

For any completed run score, if the storage write throws, the run SHALL still complete, the in-memory high score SHALL still reflect the correct maximum, and no error SHALL be logged.

**Validates: Requirements 9.7**

### Property 30: Menu and done scrolling is independent of the sleigh

For any Frame_Delta while the phase is `menu` or `done`, the Track's scroll distance SHALL advance by `MENU_SCROLL_SPEED * dt` regardless of the sleigh's speed or position.

**Validates: Requirements 9.8**

### Property 31: Frame delta is the clamped inter-frame interval

For any sequence of animation-frame timestamps, the Frame_Delta passed to `update` SHALL equal the time since the previous frame, clamped to at most `MAX_FRAME_DELTA`.

**Validates: Requirements 10.1, 10.2**

### Property 32: Resize updates renderer size and camera aspect

For any window width and height the canvas resizes to, the renderer's output size and the camera's aspect ratio SHALL be updated to match that width and height.

**Validates: Requirements 10.3**

### Property 33: Pixel ratio is capped

For any device pixel ratio, the renderer's effective pixel ratio SHALL equal the smaller of that value and `PIXEL_RATIO_CAP`.

**Validates: Requirements 10.4**

### Property 34: Hidden duration never becomes a Frame_Delta

For any duration the tab spends hidden, the first Frame_Delta computed after the tab becomes visible again SHALL not include the hidden duration.

**Validates: Requirements 10.7**

### Property 35: Chase camera follows the sleigh with bounded, convergent lateral lag

For any sleigh position and any Frame_Delta while racing, the camera SHALL be positioned at the sleigh's position offset by `CAMERA_BACK` and `CAMERA_HEIGHT` and SHALL look at a point `CAMERA_LOOK_AHEAD` ahead of the sleigh; the camera's lateral position SHALL move toward the sleigh's lateral position by the fraction `CAMERA_FOLLOW_LERP * dt` of the remaining distance each update, never overshooting past the sleigh's lateral position.

**Validates: Requirements 11.1, 11.2**

### Property 36: Field of view is a bounded function of speed

For any speed within the valid range while racing, the camera's field of view SHALL increase monotonically with speed and SHALL never exceed `CAMERA_FOV_MAX`.

**Validates: Requirements 11.3**

### Property 37: Menu and done phases hold a fixed camera pose

For any camera state left over from a prior racing session, while the phase is `menu` or `done` the camera SHALL be positioned and oriented at exactly `MENU_CAMERA_POSE`, independent of that prior state.

**Validates: Requirements 11.4**

### Property 38: Asset URLs resolve relative to the configured base path

For any configured site base path, asset URLs the Game constructs SHALL be prefixed with that base path rather than resolved from the domain root.

**Validates: Requirements 12.2**


## Error Handling

| Failure | Handling | Requirement |
|---|---|---|
| `sleigh.glb` fails to load (network error, bad file, decode error) | Caught in `Sleigh_Loader`; log exactly one `console.warn`; build and use the procedural fallback sleigh so the run stays playable | 4.7 |
| `localStorage.setItem` throws or `localStorage` is unavailable (private browsing, quota, disabled storage) | Caught in `state.ts`; the run continues, the in-memory `highScore` field is still updated and used for the game-over display, and no `console.error` is logged | 9.7 |
| `Frame_Delta` spikes (tab was busy, a long GC pause, or the tab was backgrounded without visibility API firing in time) | Clamped to `MAX_FRAME_DELTA` in `main.ts` before any `update` call, so no module ever sees an implausible `dt` | 10.2 |
| Tab hidden for an extended period | `visibilitychange` sets a `paused` flag; the loop skips `update`/`render` while hidden and resets its last-timestamp reference on resume, so the resume frame's `dt` is a normal small value, not the hidden duration | 10.7 |
| Window loses focus mid-input (alt-tab, dev tools) | `input.ts`'s `blur` handler zeroes `steer` and clears all held-key state immediately, so no key appears "stuck" on return | 3.9 |
| Canvas/window resized to extreme or zero dimensions | `main.ts`'s resize handler recomputes aspect ratio defensively (guarding divide-by-zero on a zero-height event, which some browsers fire transiently during rotation) before applying it to the camera | 10.3 |
| Unknown/malformed mesh names in a loaded GLTF | Mesh names are ignored; every loaded mesh is a body mesh and gets the shared red material, and trim is added as procedural child geometry from `SLEIGH_TRIM` | 4.5 |

No error in this feature's scope is surfaced to the player as text; `requirements.md` only asks for console warnings (never `console.error`) on the two recoverable failure paths above, and silent continuation everywhere else, consistent with "no console errors on a complete run" (Requirement 10.9).

## Testing Strategy

### Unit and integration tests

Unit tests cover the parts of this design that are either fixed examples, architectural/call-order checks, or static content/configuration checks that a property test cannot meaningfully exercise:

- Config constant value checks (Requirements 2.2, 2.3, 2.4) and the runtime assertion guards described in Components and Interfaces.
- Keyboard mapping for each of the four left/right key combinations is covered by Property 2 directly; no separate unit test duplicates it.
- `initInput` sets `touch-action: none` on the canvas (3.10).
- `Sleigh_Loader` integration: a mocked `GLTFLoader.loadAsync` resolving with a small synthetic scene, and a second test with it rejecting, asserting the fallback box sleigh and exactly one `console.warn` (4.1, 4.7).
- One segment's constructed children include a road mesh, edge-line mesh(es), and scenery meshes built from the shared geometry/material pools (5.4).
- HUD DOM structure: gauge markup includes Sweet_Spot/Red_Zone regions with the Red_Zone element carrying the red color (8.1); the on-screen ACTION button exists, is wired to the same `action` latch as Space, and is present in the DOM for touch media (8.6); HUD update call count matches frame count during a short simulated racing sequence (8.3).
- Fixed update order: a spy-based test asserting `state.update` calls `sleigh.update`, then `track.update`, then `hud.update`, in that order, for several consecutive frames (9.9, call-order portion only).
- Initial boot state: after `createRunState`, phase is `menu` and the HUD shows the title/start prompt (9.1).
- Scene setup: at most one `THREE.DirectionalLight` exists and its shadow map (if present) is at most `SHADOW_MAP_SIZE`, or no shadow map is used (10.5).
- Allocation spot-checks: run several frames with unchanged `Run_State` values and assert the HUD's cached DOM-write guards skip redundant writes (8.8); run several frames of `main`/`sleigh`/`track` update with a basic allocation counter (e.g., wrapping `new THREE.Vector3` in test doubles) to confirm no constructor calls happen after the first frame (10.6).
- `ASSETS.md` contains a `sleigh.glb` row with source, license, and attribution, and the committed file is ≤ 2,097,152 bytes (4.8, 4.9) — a small Node script run in CI, not a unit test against application code.
- Build/tooling checks run through `npm run build`: zero TypeScript errors, no `any` in `src/` gameplay modules (grep-based check), `dist/` is produced, module line counts are ≤ 300 or carry an exception comment (1.2–1.4, 1.7, 2.5).
- Manual/CI smoke checklist (not unit tests): `.kiro/` absent from `.gitignore` (1.6); no network requests fire during a played run, checked via the browser network panel (1.5); a full run on desktop Chrome produces no console errors (10.9); `dist/` serves correctly from a static file server and from a subpath (12.1); total asset weight stays under 10 MB with no texture over 1024px (10.8); the viewport meta tag disables zoom (12.3).

### Property-based tests

Written with **fast-check** running under Vitest (`vitest --run` for single execution — do not use watch mode). Each test runs a minimum of 100 iterations and is tagged with a comment referencing its design property, using the format:

```
// Feature: sleighline-core-game-loop, Property 11: Needle classification exactly partitions 0 to 1
```

Every property test targets a pure function extracted from its module (e.g., `classifyNeedle`, a standalone `applyBoost(speed, needle, cooldown, dt)`-style reducer, a standalone `clampSteerToInput(canvasWidth, pointerX)` helper, a standalone `formatTime(seconds)` helper, a standalone camera-pose and lerp helper) rather than the full Three.js/DOM-integrated module, so that fast-check can generate hundreds of inputs cheaply with no renderer, DOM, or network cost. Where a property concerns Three.js objects (e.g., Property 6–8's bounding-box math), the test constructs plain `THREE.Box3`/synthetic `BufferGeometry` instances in memory — no GLTF file I/O or GPU context is involved.

Properties 1–5 and 38 are tested against `input.ts`'s exported pure-ish helpers (the DOM listeners are thin wrappers that call these helpers; the helpers themselves take synthetic event-like values as arguments so they can be driven directly by fast-check generators without constructing real `PointerEvent`/`KeyboardEvent` instances).

All 38 correctness properties from this document map one-to-one to one property-based test each; the design's property-reflection pass already removed redundant candidates before this mapping, so there is no many-to-one collapsing left to do at the test level beyond what Properties 9, 18, 19/20, 21, 23, and 31 already express as single combined statements.
