# Implementation Plan: SLEIGHLINE Core Game Loop

## Overview

Implementation language: TypeScript (Vite + Three.js, tested with Vitest and fast-check). The plan builds the project bottom-up: scaffold and config, shared `RunState`, then each gameplay module (input, sleigh, track, HUD) as a pure-logic core plus a thin Three.js/DOM shell, then the state machine, then `main.ts` wiring. Every module is wired into `state.ts` or `main.ts` in the same phase it is built, so no code is left orphaned.

Test conventions: each property test lives in its own file `tests/properties/propertyNN.test.ts` (NN = design property number) and starts with the comment `// Feature: sleighline-core-game-loop, Property N: <title>`, with at least 100 iterations. Unit tests live in one file per task under `tests/unit/`. Run tests with `npx vitest --run`.

## Tasks

- [x] 1. Project scaffold, config, and shared run state
  - [x] 1.1 Create the Vite + TypeScript + Three.js project skeleton
    - Create `package.json` (scripts `dev`, `build` to `dist/`, `test` as `vitest --run`; dependencies `three`; dev dependencies `typescript`, `vite`, `vitest`, `fast-check`, `@types/three`), `tsconfig.json` (strict), `vite.config.ts` with `base: './'`, and a Vitest config
    - Create `index.html` at the root with a canvas, HUD root element, on-screen ACTION button, and a viewport meta tag that disables zoom
    - Confirm `.kiro/` is not listed in `.gitignore`
    - _Requirements: 1.1, 1.3, 1.6, 12.1, 12.2, 12.3_

  - [x] 1.2 Implement `src/config.ts`
    - Define every tuning constant listed in the design as SCREAMING_SNAKE_CASE exports, including colors, camera values, `MENU_CAMERA_POSE`, `SCENERY_SEED`, and `HIGH_SCORE_STORAGE_KEY`
    - Set `RUN_DURATION` between 120 and 180 and `PIXEL_RATIO_CAP` to 2
    - Add load-time assertions that `SWEET_SPOT_MIN < SWEET_SPOT_MAX < 1` and that `RUN_DURATION` is in range
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5_

  - [x] 1.3 Write unit tests for config values and guards
    - File `tests/unit/config.test.ts`; check run duration range, sweet spot ordering, pixel ratio cap of 2, and that every required constant is exported
    - _Requirements: 2.1, 2.2, 2.3, 2.4_

  - [x] 1.4 Add the `sleigh.glb` ledger row and an asset check script
    - Add a `sleigh.glb` row to `ASSETS.md` with source, license, and attribution text
    - Create `scripts/check-assets.mjs` that fails if `public/assets/sleigh.glb` exceeds 2,097,152 bytes, if total assets exceed 10 MB, or if `ASSETS.md` has no `sleigh.glb` row; add it as an npm script `check:assets`
    - _Requirements: 4.8, 4.9, 10.8_

  - [x] 1.5 Define `RunState` and `createRunState` in `src/state.ts`
    - Export `Phase`, `RunState` (phase, distanceTraveled, speed, needle, perfectCount, weakCount, overheatCount, coal, timeRemaining, doneAt, highScore, lastEvent) and `createRunState()` returning the `menu` phase with a fresh state
    - _Requirements: 9.1, 9.9_

- [x] 2. Unified input module
  - [x] 2.1 Implement `src/input.ts`
    - Export `InputState`, `initInput(canvas, actionButton)`, `getInput()`, and `consumeAction()`
    - Export pure helpers (key-set to steer, pointer offset to steer, touch drag to steer, action latch) that take synthetic event-like values
    - Map A/Left and D/Right to steer, with both held giving 0; keyboard overrides pointer while any direction key is held
    - Map mouse move and touch drag on the canvas to clamped steer; ACTION comes only from Space or the on-screen button, as a one-frame edge with no key-repeat
    - Reset steer and held keys on window blur; set `touch-action: none` on the canvas; keep all raw DOM event reads in this module
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8, 3.9, 3.10, 3.11_

  - [x] 2.2 Write property test for the one-frame action edge
    - **Property 1: Action is a one-frame edge from either source**
    - **Validates: Requirements 3.1, 3.7, 3.8**

  - [x] 2.3 Write property test for key steer combinations
    - **Property 2: Steer stays within range for any left/right key combination**
    - **Validates: Requirements 3.2, 3.3, 3.4**

  - [x] 2.4 Write property test for pointer steer
    - **Property 3: Pointer steer is proportional and clamped**
    - **Validates: Requirements 3.5**

  - [x] 2.5 Write property test for touch drag steer
    - **Property 4: Touch drag steer is proportional and clamped**
    - **Validates: Requirements 3.6**

  - [x] 2.6 Write property test for window blur reset
    - **Property 5: Window blur clears input state**
    - **Validates: Requirements 3.9**

  - [x] 2.7 Write unit test for canvas touch-action
    - File `tests/unit/input.test.ts`; assert `initInput` sets `touch-action: none`
    - _Requirements: 3.10_

- [x] 3. Sleigh movement, needle, and boost logic
  - [x] 3.1 Implement sleigh state and update logic in `src/sleigh.ts`
    - Export `SleighObject`, pure `classifyNeedle(needle)` (weak below `SWEET_SPOT_MIN`, perfect through `SWEET_SPOT_MAX`, overheat above), and `update(dt, runState, input, sleigh)`
    - While `racing`: accelerate toward `SLEIGH_MAX_SPEED` and decay overshoot at `BOOST_DECAY_RATE`; clamp speed to `SLEIGH_MIN_SPEED..SLEIGH_MAX_SPEED + BOOST_OVERSHOOT`; move laterally by `steer * STEER_SPEED * dt` clamped to the lane; set bank to `steer * SLEIGH_MAX_BANK`; sweep the needle modulo 1; tick cooldown
    - On ACTION with cooldown at 0, apply Perfect/Weak/Overheat effects (speed, coal penalty, needle reset, `lastEvent`, counts), then start `BOOST_COOLDOWN`
    - Do nothing when the phase is `menu` or `done`; write speed, needle, and distance into `RunState`; allocate no objects in the update path
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 7.7, 7.8, 7.9, 10.6_

  - [x] 3.2 Write property test for needle classification
    - **Property 11: Needle classification exactly partitions 0 to 1**
    - **Validates: Requirements 7.8**

  - [x] 3.3 Write property test for Perfect Boost
    - **Property 12: Perfect Boost adds gain and resets the needle**
    - **Validates: Requirements 7.3**

  - [x] 3.4 Write property test for Weak Boost
    - **Property 13: Weak Boost adds gain and resets the needle**
    - **Validates: Requirements 7.4**

  - [x] 3.5 Write property test for Overheat
    - **Property 14: Overheat subtracts speed, floored, and adds coal**
    - **Validates: Requirements 7.5**

  - [x] 3.6 Write property test for cooldown
    - **Property 15: Cooldown blocks repeated ACTION effects**
    - **Validates: Requirements 7.6**

  - [x] 3.7 Write property test for speed bounds and decay
    - **Property 16: Speed stays bounded and decays above the max**
    - **Validates: Requirements 7.7**

  - [x] 3.8 Write property test for non-racing phases
    - **Property 17: No boost or overheat effect outside racing**
    - **Validates: Requirements 7.9**

  - [x] 3.9 Write property test for acceleration and needle sweep
    - **Property 18: Acceleration and needle sweep are frame-delta-linear and wrap correctly**
    - **Validates: Requirements 6.1, 7.1, 7.2**

  - [x] 3.10 Write property test for lateral displacement and bank
    - **Property 19: Lateral displacement and bank are proportional to steer and dt**
    - **Validates: Requirements 6.2, 6.5**

  - [x] 3.11 Write property test for lateral clamp and hold
    - **Property 20: Lateral position stays in range and holds at the limit**
    - **Validates: Requirements 6.3, 6.4**

  - [x] 3.12 Write property test for frame-rate independence
    - **Property 21: Displacement is frame-rate independent**
    - **Validates: Requirements 6.6**

- [x] 4. Sleigh model loader
  - [x] 4.1 Implement the Sleigh_Loader and `createSleigh` in `src/sleigh.ts`
    - Export `assetUrl(path)` built on `import.meta.env.BASE_URL`, and pure normalization helpers (scale to `SLEIGH_LENGTH` along `SLEIGH_FORWARD_AXIS`, center X/Z at origin, ground at Y=0, yaw by `SLEIGH_YAW_OFFSET`)
    - Load `sleigh.glb` with `GLTFLoader` (`three/addons/loaders/GLTFLoader.js`), apply the shared red material to the loaded body mesh, and add procedural trim child geometry from `SLEIGH_TRIM` config (2 gold runner rails, side strips, 2 emissive gold lanterns, emissive cyan side strips) using a fixed set of 4 shared materials (`SLEIGH_MATERIAL`)
    - On load failure, log exactly one `console.warn` and build a procedural box sleigh from `FALLBACK_SLEIGH` of the same normalized length using the same shared materials and trim
    - `createSleigh(scene)` adds the group to the scene and returns a `SleighObject`
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7, 12.2_

  - [x] 4.2 Write property test for forward-axis length
    - **Property 6: Model normalization fixes forward-axis length**
    - **Validates: Requirements 4.2**

  - [x] 4.3 Write property test for centering and grounding
    - **Property 7: Model normalization centers and grounds the model**
    - **Validates: Requirements 4.3**

  - [x] 4.4 Write property test for shared materials
    - **Property 8: Sleigh meshes use a fixed small set of shared materials**
    - **Validates: Requirements 4.5, 4.6**

  - [x] 4.5 Write property test for asset URL base path
    - **Property 38: Asset URLs resolve relative to the configured base path**
    - **Validates: Requirements 12.2**

  - [x] 4.6 Write unit tests for loader success and fallback
    - File `tests/unit/sleigh-loader.test.ts`; mock `GLTFLoader.loadAsync` to resolve with a synthetic scene and to reject; assert the fallback sleigh and exactly one `console.warn`
    - _Requirements: 4.1, 4.7_

- [x] 5. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 6. Endless recycled track
  - [x] 6.1 Implement `src/track.ts`
    - Export `TrackState`, `createTrack(scene)`, and `update(dt, runState, track)`
    - Build `SEGMENT_COUNT` segments once, each `SEGMENT_LENGTH` long, with a road, neon edge lines, and scenery on both sides, all from shared geometries and materials; set night sky background and fog once
    - Recycle segments that fall more than `SEGMENT_RECYCLE_DISTANCE` behind to the far end by changing only `zOffset` and `sceneryVariant` from a seeded PRNG using `SCENERY_SEED`; create or dispose nothing during recycling
    - Scroll by `runState.speed` while `racing` and by `MENU_SCROLL_SPEED` in `menu` and `done`; use gold and neon colors for lights and edges and red only for danger elements
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 5.7, 9.8, 10.6_

  - [x] 6.2 Write property test for pool contiguity and recycling
    - **Property 9: Track pool stays contiguous and within bounds while recycling**
    - **Validates: Requirements 5.1, 5.2, 5.3**

  - [x] 6.3 Write property test for deterministic scenery
    - **Property 10: Scenery variant sequence is deterministic under a fixed seed**
    - **Validates: Requirements 5.6**

  - [x] 6.4 Write property test for menu and done scrolling
    - **Property 30: Menu and done scrolling is independent of the sleigh**
    - **Validates: Requirements 9.8**

  - [x] 6.5 Write unit test for segment composition
    - File `tests/unit/track.test.ts`; assert a segment contains road, edge line, and scenery meshes using shared geometry and material instances
    - _Requirements: 5.4, 5.5_

- [x] 7. HUD
  - [x] 7.1 Implement `src/hud.ts` and HUD styling
    - Export `HudHandle`, `createHud(root, onAction)`, `update(dt, runState, hud)`, and a pure `formatTime(seconds)` helper
    - Build all DOM nodes once: needle gauge with marked Sweet_Spot and a red Red_Zone, speed, timer (m:ss), coal, PERFECT and OVERHEAT flashes lasting `HUD_FLASH_DURATION`, title/start panel, game-over panel (distance, Perfect_Boost count, coal, high score), and the on-screen ACTION button wired through `onAction`
    - Write to the DOM only when a value changed, using cached last values; make this module the only writer of HUD DOM
    - Add HUD CSS (in `index.html` or a stylesheet) with the button visible on touch devices
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5, 8.6, 8.7, 8.8, 9.1, 9.4, 10.6_

  - [x] 7.2 Write property test for time formatting
    - **Property 22: Timer formatting is correct for any remaining time**
    - **Validates: Requirements 8.2**

  - [x] 7.3 Write property test for flash duration
    - **Property 23: Event flashes last exactly the configured duration**
    - **Validates: Requirements 8.4, 8.5**

  - [x] 7.4 Write unit tests for HUD structure and update guards
    - File `tests/unit/hud.test.ts`; check gauge zones and red Red_Zone, ACTION button presence and wiring, title panel on boot, and that unchanged values cause no DOM writes
    - _Requirements: 8.1, 8.3, 8.6, 8.8, 9.1_

- [x] 8. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 9. State machine
  - [x] 9.1 Implement `update` and phase transitions in `src/state.ts`
    - Export `update(dt, runState, deps)` that calls `sleigh.update`, `track.update`, `hud.update` in that fixed order every frame, and copies sleigh distance into `RunState` so track and sleigh stay decoupled
    - `menu` to `racing` on ACTION: reset distance, counts, coal, needle, set speed to `SLEIGH_BASE_SPEED` and `timeRemaining` to `RUN_DURATION`
    - While `racing`, decrease `timeRemaining` by `dt`; at 0 enter `done`, record `doneAt`, compute the score, and persist the high score under `HIGH_SCORE_STORAGE_KEY` only if higher, inside a try/catch that logs nothing and keeps an in-memory high score
    - `done` to `menu` on ACTION once `RESTART_LOCKOUT` seconds have passed; load the stored high score at start with the same safe handling
    - _Requirements: 9.2, 9.3, 9.4, 9.5, 9.6, 9.7, 9.8, 9.9_

  - [x] 9.2 Write property test for run reset on start
    - **Property 24: Entering racing resets Run_State regardless of prior values**
    - **Validates: Requirements 9.2**

  - [x] 9.3 Write property test for timer countdown
    - **Property 25: Timer counts down linearly while racing**
    - **Validates: Requirements 9.3**

  - [x] 9.4 Write property test for run end summary
    - **Property 26: Timer reaching zero ends the run with a consistent summary**
    - **Validates: Requirements 9.4**

  - [x] 9.5 Write property test for restart lockout
    - **Property 27: Restart is locked out until the configured duration elapses**
    - **Validates: Requirements 9.5**

  - [x] 9.6 Write property test for high score maximum
    - **Property 28: High score storage keeps the maximum**
    - **Validates: Requirements 9.6**

  - [x] 9.7 Write property test for storage failure
    - **Property 29: Storage failure does not interrupt the run**
    - **Validates: Requirements 9.7**

  - [x] 9.8 Write unit tests for update order and boot phase
    - File `tests/unit/state.test.ts`; spy on sleigh, track, and hud updates and assert call order over several frames; assert the initial phase is `menu`
    - _Requirements: 9.1, 9.9_

- [x] 10. Main loop, renderer, and camera
  - [x] 10.1 Implement `src/main.ts`
    - Export pure helpers for frame delta clamping, effective pixel ratio, resize math, chase camera pose with lateral lerp, speed-based FOV, and menu camera pose; run the boot in a `start()` function that is skipped under test
    - Create the renderer (pixel ratio capped by `PIXEL_RATIO_CAP`), scene, perspective camera, at most one directional light with shadow map no larger than `SHADOW_MAP_SIZE` (or blob shadows), then call `createSleigh`, `createTrack`, `createHud`, `createRunState`, and `initInput`
    - Run the `requestAnimationFrame` loop: compute `dt`, clamp to `MAX_FRAME_DELTA`, call `state.update`, place the camera, render
    - Handle `resize` (guard zero height) and `visibilitychange` (pause, and reset the last timestamp on resume so hidden time never becomes `dt`)
    - Allocate no objects per frame after the first frame
    - _Requirements: 10.1, 10.2, 10.3, 10.4, 10.5, 10.6, 10.7, 11.1, 11.2, 11.3, 11.4_

  - [x] 10.2 Write property test for frame delta
    - **Property 31: Frame delta is the clamped inter-frame interval**
    - **Validates: Requirements 10.1, 10.2**

  - [x] 10.3 Write property test for resize
    - **Property 32: Resize updates renderer size and camera aspect**
    - **Validates: Requirements 10.3**

  - [x] 10.4 Write property test for pixel ratio cap
    - **Property 33: Pixel ratio is capped**
    - **Validates: Requirements 10.4**

  - [x] 10.5 Write property test for hidden duration
    - **Property 34: Hidden duration never becomes a Frame_Delta**
    - **Validates: Requirements 10.7**

  - [x] 10.6 Write property test for chase camera
    - **Property 35: Chase camera follows the sleigh with bounded, convergent lateral lag**
    - **Validates: Requirements 11.1, 11.2**

  - [x] 10.7 Write property test for field of view
    - **Property 36: Field of view is a bounded function of speed**
    - **Validates: Requirements 11.3**

  - [x] 10.8 Write property test for menu camera pose
    - **Property 37: Menu and done phases hold a fixed camera pose**
    - **Validates: Requirements 11.4**

  - [x] 10.9 Write unit tests for scene setup and allocation
    - File `tests/unit/main.test.ts`; assert at most one directional light and shadow map size limit, and that no constructor calls occur in update paths after the first frame
    - _Requirements: 10.5, 10.6_

- [x] 11. Build verification script and final wiring
  - Create `scripts/check-source.mjs` that fails if any `src/*.ts` module exceeds 300 lines without a top-of-file exception comment, or if `any` types appear in `src/`; add it as npm script `check:source`
  - Add a `verify` npm script running `tsc --noEmit`, `vitest --run`, `check:source`, `check:assets`, and `vite build`
  - Confirm `main.ts` passes every dependency (sleigh, track, hud, input, run state) into `state.update` and that the HUD ACTION button forwards into the `input.ts` action latch
  - _Requirements: 1.2, 1.3, 1.4, 1.7, 2.5, 3.7, 8.6, 9.9_

- [x] 12. Extend the asset check to cover texture dimensions
  - Extend `scripts/check-assets.mjs` to read the JSON chunk of every `.glb` under `public/assets`, decode image width and height from embedded PNG and JPEG buffers referenced through `bufferViews`, and also decode any external image files the glTF `images` array references by `uri`
  - Fail with a message naming the file and image when any texture exceeds 1024 px in either dimension; a GLB with no textures passes
  - Keep `check:assets` in the `verify` script and keep the existing size and ledger checks
  - _Requirements: 10.8_

- [x] 13. Add a subpath hosting check to the build verification
  - Confirm `vite.config.ts` sets `base: './'` (already set)
  - Create `scripts/check-subpath.mjs` that serves `dist/` from the subpath `/kiro-shift/` with a small static node server on an ephemeral port, then requests `index.html`, the built JS file referenced by `index.html`, and `assets/sleigh.glb` from that subpath and fails unless each returns HTTP 200
  - Fail if `index.html` references any script, stylesheet, or asset with an absolute (leading `/`) or external URL instead of a relative URL
  - Add npm script `check:subpath` and run it in `verify` after `vite build`
  - Rationale: GitHub Pages project sites are served from a repository subpath, and that is the deploy that ships
  - _Requirements: 12.1, 12.2_

- [ ]* 14. Manual check: full desktop Chrome run with a clean console (Human check — do not auto-execute)
  - This task is performed by a person and is not part of `npm run verify`. The task runner must not auto-complete it
  - Run `npm run build`, serve `dist/`, open it in desktop Chrome with DevTools Console open, and confirm each item:
    - Start from the title screen
    - ACTION works via Space and via the on-screen button
    - A/D and Left/Right arrows steer left and right matching the on-screen direction
    - Needle sweep and Perfect, Weak, and Overheat feedback appear correctly
    - Timer reaches zero and the game-over panel shows distance, Perfect count, coal, and high score
    - Restart works after the lockout
    - High score persists across a page reload
    - Hiding and resuming the tab causes no time jump
    - Resizing the window works
    - Console shows zero errors and zero warnings for the whole run
  - Result/date/tester: ____
  - _Requirements: 10.9_

- [x] 15. Final checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for a faster MVP.
- Each task references specific requirements for traceability, and each property test references its design property number.
- `public/assets/sleigh.glb` is now 1,472,596 bytes, under the 2 MB limit enforced by task 1.4's check.
- Requirement checked only by hand and not covered by an automated task: no network requests during play (1.5). The texture limit (10.8) is covered by task 12, subpath hosting (12.1) by task 13, and the clean Chrome run (10.9) by the manual task 14.
- Per-task property test files (`tests/properties/propertyNN.test.ts`) keep parallel tasks from writing to the same file.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2", "1.4"] },
    { "id": 2, "tasks": ["1.3", "1.5", "2.1"] },
    { "id": 3, "tasks": ["2.2", "2.3", "2.4", "2.5", "2.6", "2.7", "3.1"] },
    { "id": 4, "tasks": ["3.2", "3.3", "3.4", "3.5", "3.6", "3.7", "3.8", "3.9", "3.10", "3.11", "3.12", "4.1"] },
    { "id": 5, "tasks": ["4.2", "4.3", "4.4", "4.5", "4.6"] },
    { "id": 6, "tasks": ["5"] },
    { "id": 7, "tasks": ["6.1", "7.1"] },
    { "id": 8, "tasks": ["6.2", "6.3", "6.4", "6.5", "7.2", "7.3", "7.4"] },
    { "id": 9, "tasks": ["8"] },
    { "id": 10, "tasks": ["9.1"] },
    { "id": 11, "tasks": ["9.2", "9.3", "9.4", "9.5", "9.6", "9.7", "9.8", "10.1"] },
    { "id": 12, "tasks": ["10.2", "10.3", "10.4", "10.5", "10.6", "10.7", "10.8", "10.9"] },
    { "id": 13, "tasks": ["11"] },
    { "id": 14, "tasks": ["12", "13"] },
    { "id": 15, "tasks": ["14"] },
    { "id": 16, "tasks": ["15"] }
  ]
}
```
