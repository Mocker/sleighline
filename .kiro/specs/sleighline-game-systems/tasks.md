# Implementation Plan: sleighline-game-systems

## Overview

Implementation language: TypeScript (existing project, Vite + Vitest + fast-check). The plan extends `src/config.ts`, `src/state.ts`, `src/sleigh.ts`, `src/hud.ts`, and `src/main.ts`, and creates `src/pickups.ts`, `src/obstacles.ts`, and `src/audio.ts`. Leaf modules come first, then `state.ts` wiring, then HUD and `main.ts`, so no code is left unintegrated. Property test files continue the existing sequence: Property N in the design is written to `tests/properties/property{38+N}.test.ts` (Property 1 is `property39.test.ts`, Property 35 is `property73.test.ts`). Each property test is tagged `Feature: sleighline-game-systems, Property N: <title>` and runs at least 100 iterations.

## Scope Flags

Nothing in this plan adds new track types, difficulty levels, extra vehicles, a third input, or external assets. Markers, present, drones, and ice patches use primitive Three.js geometry and materials only. The sound set is the five sounds in the brief: pickup bell jingle, delivery chime, Perfect Boost whoosh, overheat buzz, and drone-hit thud. The mute toggle is a HUD UI control, not a gameplay input.

## Tasks

- [x] 1. Add game-systems constants and load-time guards to `src/config.ts`
  - Add the chimney, pickup, obstacle, scoring, and audio constants and the `AUDIO_EVENTS` table from the design
  - Add load-time guards in the existing guard style: `ICE_STEERING_FACTOR` in (0, 1), `MULTIPLIER_MAX >= 1`, each `AUDIO_EVENTS` duration at most `AUDIO_MAX_SOUND_DURATION`
  - _Requirements: 1.15, 2.10, 3.13, 5.9, 6.6, 6.8, 7.3_

- [x] 2. Extend run state and scoring in `src/state.ts`
  - [x] 2.1 Extend `RunState`, `lastEvent`, `computeScore`, and add the event-priority helper
    - Add the new `RunState` fields from the design, including `highScoreBeaten`, and initialize them in `createRunState`
    - Widen `lastEvent` to `'perfect' | 'overheat' | 'pickup' | 'delivery' | 'drone' | null`
    - Extend `computeScore` with optional `deliveryPickupScore` defaulting to 0, keeping non-finite input returning 0
    - Export `setEventIfHigherPriority(runState, candidate)` with priority drone, overheat, delivery, perfect, pickup
    - Export `createSeededRng` from `src/track.ts` if it is not already exported, without changing its behavior
    - _Requirements: 4.1, 4.2, 4.3, 4.5, 4.6, 5.10, 5.11_

  - [ ]* 2.2 Write property test for computeScore formula
    - **Property 18: computeScore formula holds for all finite inputs and non-finite inputs yield 0**
    - **Validates: Requirements 4.1, 4.2, 4.3, 4.5**
    - File: `tests/properties/property56.test.ts`

  - [ ]* 2.3 Write property test for computeScore backward compatibility
    - **Property 19: computeScore is backward compatible with the three-field call**
    - **Validates: Requirements 4.6**
    - File: `tests/properties/property57.test.ts`

  - [ ]* 2.4 Write property test for lastEvent priority
    - **Property 29: lastEvent is single-valued and priority-ordered**
    - **Validates: Requirements 5.10, 5.11**
    - File: `tests/properties/property67.test.ts`. Test against the Requirement 5.10 value set: perfect | overheat | pickup | delivery | drone | null.

- [x] 3. Implement `src/pickups.ts`
  - [x] 3.1 Implement placement, markers, and reset
    - Create `createPickups(scene)` placing chimneys, bells, and candy canes with seeded RNG from Config
    - Build chimney, bell, candy cane, and present markers from primitive geometry, preallocated at creation
    - Implement `resetPickups(state, runState)` restoring every entity to undelivered/uncollected, multiplier 1, scores 0
    - _Requirements: 1.1, 1.2, 2.1, 4.4, 7.1, 7.9_

  - [x] 3.2 Implement delivery window, Drop resolution, collection, and present fall
    - Pure `deliveryWindowActive(trackDistance, laneOffset, chimneys)` per Requirement 1.3
    - `update(dt, runState, state)`: resolve `pendingDrop` to the nearest satisfying undelivered chimney, add `SCORE_DELIVERY * multiplier`, increment `deliveryCount`, leave multiplier unchanged
    - Radius-gated pickup collection: score scaled by multiplier, multiplier +1 capped at `MULTIPLIER_MAX`, `boostRefillPending += PICKUP_BOOST_REFILL`, update `maxMultiplierReached`, hide marker
    - Set events through `setEventIfHigherPriority`, advance the present-fall animation, write `runState.deliveryWindowActive`
    - Do no per-frame allocation in `update`
    - _Requirements: 1.3, 1.5, 1.8, 1.9, 1.13, 1.14, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7, 2.8, 2.9, 7.4, 7.11_

  - [ ]* 3.3 Write property test for chimney markers
    - **Property 2: Every placed chimney has a marker**
    - **Validates: Requirements 1.2**
    - File: `tests/properties/property40.test.ts`

  - [ ]* 3.4 Write property test for the delivery window predicate
    - **Property 3: Delivery window predicate matches its definition**
    - **Validates: Requirements 1.3**
    - File: `tests/properties/property41.test.ts`

  - [ ]* 3.5 Write property test for nearest-chimney delivery
    - **Property 5: Drop delivers only the nearest satisfying chimney**
    - **Validates: Requirements 1.5, 1.8**
    - File: `tests/properties/property43.test.ts`

  - [ ]* 3.6 Write property test for single delivery per chimney
    - **Property 7: Each chimney delivers at most once**
    - **Validates: Requirements 1.9**
    - File: `tests/properties/property45.test.ts`

  - [ ]* 3.7 Write property test for the present-fall animation
    - **Property 9: Present-fall animation progresses and terminates**
    - **Validates: Requirements 1.13**
    - File: `tests/properties/property47.test.ts`

  - [ ]* 3.8 Write property test for pickup collection gating
    - **Property 10: Pickup collection is radius-gated and single-use**
    - **Validates: Requirements 2.2**
    - File: `tests/properties/property48.test.ts`

  - [ ]* 3.9 Write property test for pickup effects
    - **Property 11: Collecting a pickup applies all of its effects together**
    - **Validates: Requirements 2.3, 2.4, 2.5, 2.6, 2.7**
    - File: `tests/properties/property49.test.ts`

  - [ ]* 3.10 Write property test for delivery scoring
    - **Property 12: Delivery scoring is multiplier-scaled and multiplier-neutral**
    - **Validates: Requirements 2.8, 2.9**
    - File: `tests/properties/property50.test.ts`

  - [ ]* 3.11 Write unit tests for pickups
    - Cover multiplier cap at `MULTIPLIER_MAX`, no chimney in window, two chimneys in window, reset after a run
    - File: `tests/unit/pickups.test.ts`
    - _Requirements: 1.5, 1.8, 2.5, 4.4_

- [x] 4. Implement `src/obstacles.ts`
  - [x] 4.1 Implement obstacle placement, collision, invulnerability, shake, and ice steering
    - `createObstacles(scene)` places drones and ice patches with seeded RNG and primitive-geometry markers (red drones)
    - `resetObstacles(state)`
    - Pure `steeringFactor(trackDistance, laneOffset, icePatches)` returning `ICE_STEERING_FACTOR` or 1
    - Pure `shakeOffset(shakeRemaining)` bounded by `SHAKE_MAGNITUDE`, 0 when `shakeRemaining` is 0, without allocation (write to a preallocated target or return a scalar)
    - `update(dt, runState, state)`: decay timers floored at 0, gated drone collision (multiplier reset, speed loss floored at `SLEIGH_MIN_SPEED`, invulnerability, shake, `drone` event), write `iceSteerFactor`
    - Do no per-frame allocation in `update`
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.8, 3.9, 3.10, 3.11, 3.12, 7.4, 7.11_

  - [ ]* 4.2 Write property test for drone collision
    - **Property 13: Drone collision applies all of its effects together, gated by invulnerability**
    - **Validates: Requirements 3.2, 3.5**
    - File: `tests/properties/property51.test.ts`

  - [ ]* 4.3 Write property test for ice steering factor
    - **Property 14: Ice steering factor is independent of score, speed, and invulnerability**
    - **Validates: Requirements 3.3, 3.4, 3.6**
    - File: `tests/properties/property52.test.ts`

  - [ ]* 4.4 Write property test for invulnerability countdown
    - **Property 16: Invulnerability counts down to exactly inactive**
    - **Validates: Requirements 3.8**
    - File: `tests/properties/property54.test.ts`

  - [ ]* 4.5 Write property test for screen shake bounds
    - **Property 17: Screen shake is bounded during its duration and resets after**
    - **Validates: Requirements 3.9, 3.10**
    - File: `tests/properties/property55.test.ts`

  - [ ]* 4.6 Write property test for deterministic placement
    - **Property 1: Seeded placement is deterministic**
    - **Validates: Requirements 1.1, 2.1, 3.1**
    - File: `tests/properties/property39.test.ts`. Covers chimneys, pickups, drones, and ice patches.

  - [ ]* 4.7 Write unit tests for obstacles
    - Cover speed floor at `SLEIGH_MIN_SPEED`, ice patch with invulnerability active, reset after a run
    - File: `tests/unit/obstacles.test.ts`
    - _Requirements: 3.2, 3.6, 4.4_

- [x] 5. Update `src/sleigh.ts` for Drop routing, ice steering, and boost refill
  - [x] 5.1 Implement ACTION routing and new RunState reads/writes
    - When `runState.deliveryWindowActive` and ACTION is pressed with `cooldown === 0`: set `pendingDrop = true`, `cooldown = DROP_BOOST_COOLDOWN`, skip boost math
    - Otherwise keep the existing boost behavior unchanged
    - Multiply the steering term by `runState.iceSteerFactor`
    - Write `runState.laneOffset = sleigh.position`
    - Add and clear `runState.boostRefillPending` at the top of the speed computation, through `clampSpeed`
    - Do not import `pickups.ts` or `obstacles.ts`
    - _Requirements: 1.4, 1.6, 1.7, 2.6, 3.3, 7.4, 7.6_

  - [ ]* 5.2 Write property test for ACTION routing
    - **Property 4: ACTION routes to exactly one of Drop or boost**
    - **Validates: Requirements 1.4, 1.7**
    - File: `tests/properties/property42.test.ts`

  - [ ]* 5.3 Write property test for the drop cooldown
    - **Property 6: Drop starts the drop cooldown**
    - **Validates: Requirements 1.6**
    - File: `tests/properties/property44.test.ts`

  - [ ]* 5.4 Write unit tests for sleigh changes
    - Cover boost refill consumption and clamping, ice factor of 1 by default, existing boost tests still passing
    - File: `tests/unit/sleigh-game-systems.test.ts`
    - _Requirements: 1.7, 2.6, 3.3_

- [x] 6. Implement `src/audio.ts`
  - [x] 6.1 Implement the WebAudio module
    - `createAudioState`, `unlock`, `setMuted`, `soundParamsFor`, `update` per the design
    - Generate sounds with oscillator and gain envelope from `AUDIO_EVENTS`, with duration clamped to `AUDIO_MAX_SOUND_DURATION` and volume `AUDIO_VOLUME`
    - Create no `AudioContext` before `unlock`; wrap construction and `resume()` in try/catch, leaving `ctx: null` on failure
    - Play nothing while muted or when `phase !== 'racing'`
    - Load no audio files; make no DOM access
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 6.7, 6.8, 6.11, 7.4_

  - [ ]* 6.2 Write property test for sound parameters
    - **Property 30: Each event type resolves to distinct, bounded sound parameters**
    - **Validates: Requirements 6.2, 6.6**
    - File: `tests/properties/property68.test.ts`

  - [ ]* 6.3 Write property test for no audio before first interaction
    - **Property 31: No audio plays before First_Interaction**
    - **Validates: Requirements 6.4**
    - File: `tests/properties/property69.test.ts`

  - [ ]* 6.4 Write property test for phase gating
    - **Property 32: No gameplay sounds outside the racing phase**
    - **Validates: Requirements 6.7**
    - File: `tests/properties/property70.test.ts`

  - [ ]* 6.5 Write property test for muted playback
    - **Property 34: Muted audio plays no sound**
    - **Validates: Requirements 6.11**
    - File: `tests/properties/property72.test.ts`

  - [ ]* 6.6 Write unit tests for audio
    - Cover missing or throwing `AudioContext` leaving sound disabled without errors, resume on first interaction
    - File: `tests/unit/audio.test.ts`
    - _Requirements: 6.3, 6.5_

- [x] 7. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 8. Wire new modules into `src/state.ts`
  - [x] 8.1 Wire update order, run reset, and game-over data
    - Add `pickups`, `obstacles`, `audio` to `deps` and call updates in the order sleigh, pickups, obstacles, audio, track, hud
    - Compute `deliveryWindowActive` as the design describes
    - In `startRun`, reset all new fields and call `resetPickups` and `resetObstacles`
    - In `finishRun`, set `highScoreBeaten` before updating `highScore`; keep the existing persistence
    - Stop pickup, obstacle, and delivery processing once phase is `done`
    - _Requirements: 4.4, 4.7, 5.1, 5.2, 5.5, 5.6, 7.5_

  - [ ]* 8.2 Write property test for run reset
    - **Property 20: Starting a run resets all new gameplay state**
    - **Validates: Requirements 4.4**
    - File: `tests/properties/property58.test.ts`

  - [ ]* 8.3 Write property test for high score persistence
    - **Property 21: High score persists the larger value**
    - **Validates: Requirements 4.7**
    - File: `tests/properties/property59.test.ts`

  - [ ]* 8.4 Write property test for the List timer
    - **Property 22: List timer counts down only while racing**
    - **Validates: Requirements 5.1**
    - File: `tests/properties/property60.test.ts`

  - [ ]* 8.5 Write property test for timer expiry
    - **Property 23: Timer expiry ends the run and freezes gameplay state**
    - **Validates: Requirements 5.2**
    - File: `tests/properties/property61.test.ts`

  - [ ]* 8.6 Write property test for restart lockout
    - **Property 26: Restart lockout gates the menu transition**
    - **Validates: Requirements 5.5, 5.6**
    - File: `tests/properties/property64.test.ts`

  - [ ]* 8.7 Write property test for update order
    - **Property 35: Gameplay update order is fixed**
    - **Validates: Requirements 7.5**
    - File: `tests/properties/property73.test.ts`

- [x] 9. Extend `src/hud.ts`
  - [x] 9.1 Add drop prompt, Drop_State, racing readouts, and invulnerability indicator
    - Toggle `hud-action--drop` class and a drop prompt from `runState.deliveryWindowActive`
    - Add `MULTIPLIER` and `DELIVERIES` readouts using the existing `readout()` pattern
    - Add the invulnerability indicator driven by `invulnerableRemaining > 0`
    - Add gold pulsing CSS for Drop_State in the existing HUD style mechanism
    - Avoid per-frame allocation by caching last displayed values
    - _Requirements: 1.10, 1.11, 1.12, 3.7, 5.7, 7.2, 7.11_

  - [x] 9.2 Add game-over statistics, new-high-score indicator, and NICE_Line
    - Show score, high score, delivery count, and maximum multiplier
    - Show the new-high-score indicator from `runState.highScoreBeaten`
    - Add pure `formatNiceLine(deliveryCount)` (called with `runState.deliveryCount`) returning `NAUGHTY — and proud` at or above `NICE_DELIVERY_THRESHOLD`, otherwise `PENDING`
    - _Requirements: 5.3, 5.4, 5.8, 7.2_

  - [x] 9.3 Add the Mute_Toggle
    - Corner button created in `createHud`, calling an `onMuteToggle` callback passed from `main.ts`
    - Show `SOUND: ON` or `SOUND: OFF` from a `HudHandle.audioMuted` field; `hud.ts` must not import `audio.ts`
    - Do not add a third gameplay input; the toggle is a UI control, not a gameplay input (Requirement 7.6)
    - _Requirements: 6.9, 6.10, 7.2, 7.6_

  - [ ]* 9.4 Write property test for HUD drop state
    - **Property 8: HUD drop state mirrors Delivery_Window_Active**
    - **Validates: Requirements 1.10, 1.11, 1.12**
    - File: `tests/properties/property46.test.ts`

  - [ ]* 9.5 Write property test for the invulnerability indicator
    - **Property 15: Invulnerability indicator mirrors remaining time**
    - **Validates: Requirements 3.7**
    - File: `tests/properties/property53.test.ts`

  - [ ]* 9.6 Write property test for racing HUD readouts
    - **Property 27: Racing HUD reflects multiplier, delivery count, and timer**
    - **Validates: Requirements 5.7**
    - File: `tests/properties/property65.test.ts`

  - [ ]* 9.7 Write property test for game-over HUD statistics
    - **Property 24: Game-over HUD reflects final run statistics**
    - **Validates: Requirements 5.3**
    - File: `tests/properties/property62.test.ts`

  - [ ]* 9.8 Write property test for the new-high-score indicator
    - **Property 25: New-high-score indicator matches the comparison**
    - **Validates: Requirements 5.4**
    - File: `tests/properties/property63.test.ts`

  - [ ]* 9.9 Write property test for NICE_Line text
    - **Property 28: NICE_Line text follows the delivery threshold**
    - **Validates: Requirements 5.8**
    - File: `tests/properties/property66.test.ts`

  - [ ]* 9.10 Write property test for the Mute_Toggle
    - **Property 33: Mute toggle flips state and HUD reflects it**
    - **Validates: Requirements 6.10**
    - File: `tests/properties/property71.test.ts`

  - [ ]* 9.11 Write unit tests for HUD additions
    - Cover the exact NICE_Line strings at the `NICE_DELIVERY_THRESHOLD` delivery-count boundary (threshold - 1 and threshold) and Mute_Toggle label text
    - Extend `tests/unit/hud.test.ts`
    - _Requirements: 5.8, 6.9, 6.10_

- [x] 10. Wire everything in `src/main.ts`
  - [x] 10.1 Create modules, wire deps, mute, first interaction, and screen shake
    - Call `createPickups`, `createObstacles`, `createAudioState` with the existing creators and add them to `deps`
    - Register a one-shot `pointerdown`/`keydown` listener calling `unlock(audioState)`, then remove it
    - Wire the Mute_Toggle callback to `setMuted` and keep `HudHandle.audioMuted` in sync
    - Apply `shakeOffset(runState.shakeRemaining)` to the camera or viewport each frame and restore zero when it ends, without per-frame allocation
    - _Requirements: 3.9, 3.10, 6.3, 6.4, 6.10, 7.1, 7.10_

  - [x] 10.2 Confirm `.kiro/steering/structure.md` lists the new modules
    - The design says `pickups.ts`, `obstacles.ts`, and `audio.ts` are already listed; add any that are missing
    - _Requirements: 7.8_

  - [ ]* 10.3 Write integration tests for the full run flow
    - Simulate a run from menu to done with fake deps: delivery, pickup, drone hit, timer expiry, restart lockout
    - Assert no thrown errors and no console errors
    - Extend `tests/unit/main.test.ts`
    - _Requirements: 5.2, 5.6, 7.10_

- [x] 11. Final checkpoint - Ensure all tests pass
  - Run `npm run verify` and confirm exit code 0 (`tsc --noEmit`, `vitest --run`, `check:source`, `check:assets`, `vite build`, `check:subpath`).
  - Ensure all tests pass, ask the user if questions arise.
  - _Requirements: 7.7_

## Notes

- Tasks marked with `*` are optional and can be skipped for a faster MVP
- Requirements 7.12 (a 2 to 3 minute manual play session on desktop and mobile) cannot be done by a coding agent and is excluded. Task 10.3 covers the zero-console-errors goal through automated tests only
- Requirement 7.10 and 7.12 console-error behavior is not fully testable without a browser
- Property tests validate universal correctness properties; unit tests validate examples and edge cases

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1"] },
    { "id": 1, "tasks": ["2.1"] },
    { "id": 2, "tasks": ["2.2", "2.3", "2.4", "3.1", "4.1", "5.1", "6.1"] },
    { "id": 3, "tasks": ["3.2", "3.3", "4.2", "4.3", "4.4", "4.5", "4.6", "4.7", "5.2", "5.3", "5.4", "6.2", "6.3", "6.4", "6.5", "6.6"] },
    { "id": 4, "tasks": ["3.4", "3.5", "3.6", "3.7", "3.8", "3.9", "3.10", "3.11"] },
    { "id": 5, "tasks": ["7"] },
    { "id": 6, "tasks": ["8.1"] },
    { "id": 7, "tasks": ["8.2", "8.3", "8.4", "8.5", "8.6", "8.7", "9.1"] },
    { "id": 8, "tasks": ["9.2", "9.4", "9.5", "9.6"] },
    { "id": 9, "tasks": ["9.3", "9.7", "9.8", "9.9"] },
    { "id": 10, "tasks": ["9.10", "9.11", "10.1", "10.2"] },
    { "id": 11, "tasks": ["10.3"] },
    { "id": 12, "tasks": ["11"] }
  ]
}
```
