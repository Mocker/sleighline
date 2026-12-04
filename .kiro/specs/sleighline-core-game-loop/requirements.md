# Requirements Document

## Introduction

This spec covers the core scaffold and game loop of SLEIGHLINE, a browser arcade racer. It delivers a Vite + TypeScript + Three.js project laid out per `.kiro/steering/structure.md`. The player drives a sleigh along an endless neon Christmas Eve track. The sleigh auto-accelerates, the player steers through the unified Input module, and a dash needle drives a rhythmic boost system (Perfect Boost in the sweet spot, overheat in the red zone). A HUD shows the needle gauge, and the run flows from menu to racing to game-over on a timer of 2 to 3 minutes.

Out of scope for this spec: chimney deliveries, bells and candy canes, drones and ice patches, the rhythm multiplier, and audio. These ship in later specs. The ACTION input in this spec triggers boost only. The `pickups.ts`, `obstacles.ts`, and `audio.ts` modules are not created here.

Steering consistency notes:

- `structure.md` lists no module that owns the sleigh GLB loader or the scene setup. Sleigh model loading and normalization live in `sleigh.ts`. Renderer and scene setup live in `main.ts`, kept minimal.
- `ASSETS.md` advises fixing scale, pivot, and forward axis in Blender. This spec instead normalizes them in the loader, as requested. The shipped file is still subject to the size limits in `tech.md`.
- The existing `public/assets/sleigh.glb` is 4,417,496 bytes, which exceeds the 2 MB single-GLB limit in `tech.md`. It also has no row in the `ASSETS.md` ledger. Requirement 4 makes both a deliverable.

## Glossary

- **Game**: The SLEIGHLINE browser application as a whole.
- **Main**: The `src/main.ts` module. It boots the renderer and scene, and owns the game loop.
- **Config**: The `src/config.ts` module. It holds all tuning values as SCREAMING_SNAKE_CASE constants.
- **Input**: The `src/input.ts` module. It is the only code that reads DOM events and reports `steer` (-1 to 1) and `action` (pressed this frame).
- **Sleigh**: The `src/sleigh.ts` module and the player-controlled sleigh object it manages. It covers movement, boost, and overheat.
- **Sleigh_Loader**: The part of the Sleigh module that loads `public/assets/sleigh.glb`, normalizes it, and applies materials.
- **Track**: The `src/track.ts` module. It manages track segments, segment recycling, and scenery.
- **Segment**: One reusable piece of track, with its scenery, placed ahead of the sleigh.
- **HUD**: The `src/hud.ts` module. It is the only code that updates the DOM HUD elements.
- **State_Machine**: The `src/state.ts` module. It owns run flow and the run state.
- **Run_State**: The shared state object passed to `update(dt, state)` functions. It holds the current phase, speed, needle value, score, and time remaining.
- **Phase**: One of `menu`, `racing`, or `done`.
- **Needle**: The dash needle value in the range 0 to 1 that sweeps toward the redline.
- **Sweet_Spot**: The Needle range `SWEET_SPOT_MIN` to `SWEET_SPOT_MAX`, just below the red zone, defined in Config.
- **Red_Zone**: The Needle range above `SWEET_SPOT_MAX` up to 1, defined in Config.
- **Perfect_Boost**: A boost fired with the Needle in the Sweet_Spot.
- **Weak_Boost**: A boost fired with the Needle below `SWEET_SPOT_MIN`.
- **Overheat**: The penalty applied when ACTION is pressed with the Needle in the Red_Zone.
- **ACTION**: The single action input reported by Input. In this spec it fires boost.
- **List_Timer**: The run countdown that ends the run when it reaches zero.
- **Frame_Delta**: The elapsed time `dt` in seconds between two consecutive game loop updates.

## Requirements

### Requirement 1: Project scaffold

**User Story:** As a developer, I want a Vite + TypeScript + Three.js project laid out per the steering docs, so that all later specs build on a consistent base.

#### Acceptance Criteria

1. THE Game SHALL use TypeScript, Vite, and Three.js as its only application framework dependencies.
2. THE Game SHALL provide the modules `main.ts`, `config.ts`, `input.ts`, `sleigh.ts`, `track.ts`, `hud.ts`, and `state.ts` under `src/`, and `index.html` at the project root.
3. THE Game SHALL provide `npm run dev` and `npm run build` scripts, where `npm run build` writes a static build to `dist/`.
4. WHEN `npm run build` runs, THE Game SHALL complete with zero TypeScript errors and with no `any` type in gameplay code.
5. THE Game SHALL make no network requests during gameplay.
6. THE Game SHALL leave `.kiro/` out of `.gitignore`.
7. THE Game SHALL keep each module in `src/` at or below 300 lines, or carry a comment at the top of the module that explains the exception.

### Requirement 2: Central tuning configuration

**User Story:** As a developer, I want every tuning value in one config module, so that I can balance the game without searching gameplay code.

#### Acceptance Criteria

1. THE Config SHALL define as named SCREAMING_SNAKE_CASE constants the sleigh acceleration, base speed, maximum speed, steering speed, lane half-width, Needle sweep rate, `SWEET_SPOT_MIN`, `SWEET_SPOT_MAX`, Perfect_Boost speed gain, Weak_Boost speed gain, Overheat speed loss, Overheat coal penalty, boost cooldown, run duration, Segment length, Segment count, and pixel ratio cap.
2. THE Config SHALL set the run duration to a value between 120 and 180 seconds inclusive.
3. THE Config SHALL set `SWEET_SPOT_MIN` lower than `SWEET_SPOT_MAX`, and `SWEET_SPOT_MAX` lower than 1.
4. THE Config SHALL set the pixel ratio cap to 2.
5. THE Game SHALL reference every tuning value by its Config constant name, with no numeric tuning literals in gameplay modules.

### Requirement 3: Unified input

**User Story:** As a player, I want identical steering and action controls on keyboard, mouse, and touch, so that I can play on any device.

#### Acceptance Criteria

1. THE Input SHALL report a `steer` value in the range -1 to 1 and an `action` flag that is true for exactly the frame in which ACTION was pressed.
2. WHEN the A key or the Left Arrow key is held, THE Input SHALL report a negative `steer` value.
3. WHEN the D key or the Right Arrow key is held, THE Input SHALL report a positive `steer` value.
4. WHEN both a left key and a right key are held, THE Input SHALL report a `steer` value of 0.
5. WHEN the mouse pointer moves over the game canvas, THE Input SHALL report a `steer` value proportional to the horizontal pointer offset from the canvas center, clamped to the range -1 to 1.
6. WHEN a touch pointer is dragged on the game canvas, THE Input SHALL report a `steer` value proportional to the horizontal drag offset, clamped to the range -1 to 1.
7. WHEN the Space key is pressed, or the on-screen ACTION button receives a pointer press, THE Input SHALL set `action` to true for the next frame read.
8. WHILE the Space key is held, THE Input SHALL report `action` as true only on the first frame, with no repeats until the key is released and pressed again.
9. WHEN the browser window loses focus, THE Input SHALL reset `steer` to 0 and clear any held keys.
10. THE Input SHALL set `touch-action: none` on the game canvas.
11. THE Input SHALL be the only module that reads raw DOM input events.

### Requirement 4: Sleigh model loading and normalization

**User Story:** As a player, I want to see a red and gold sleigh that faces down the track, so that the hero object looks right on screen.

#### Acceptance Criteria

1. WHEN the Game starts, THE Sleigh_Loader SHALL load `public/assets/sleigh.glb` using the GLTF loader.
2. WHEN the model is loaded, THE Sleigh_Loader SHALL scale the model so that its bounding-box length equals `SLEIGH_LENGTH` from Config.
3. WHEN the model is loaded, THE Sleigh_Loader SHALL translate the model so that its bounding-box center sits at the origin of the Sleigh object, with its lowest point on the ground plane.
4. WHEN the model is loaded, THE Sleigh_Loader SHALL rotate the model so that its longest horizontal axis points along the track's forward direction, using a `SLEIGH_FORWARD_AXIS` and `SLEIGH_YAW_OFFSET` pair defined in Config.
5. WHEN the model is loaded, THE Sleigh_Loader SHALL replace every loaded mesh material with a red material created in code (the loaded mesh is the red body) and SHALL add procedural trim as child geometry defined by `SLEIGH_TRIM` in Config: two gold runner rails, gold side strips, two emissive gold lanterns, and emissive cyan side strips. All trim dimensions, plus `SLEIGH_MATERIAL` and `FALLBACK_SLEIGH` values, SHALL be defined in Config.
6. THE Sleigh_Loader SHALL create each sleigh material once (a fixed set of 4 shared instances: red, gold, emissive gold, emissive cyan) and share it across the meshes that use it.
7. IF `sleigh.glb` fails to load, THEN THE Sleigh_Loader SHALL substitute a procedural box-based sleigh of the same normalized length and log one console warning, so that the run remains playable.
8. THE Game SHALL ship `public/assets/sleigh.glb` at 2 MB (2,097,152 bytes) or less.
9. THE Game SHALL contain a row for `sleigh.glb` in the `ASSETS.md` ledger, listing its source, its license, and its attribution text, before the file is committed.

### Requirement 5: Endless recycled track

**User Story:** As a player, I want an endless neon Christmas Eve city track, so that the run never reveals an edge or a gap.

#### Acceptance Criteria

1. THE Track SHALL maintain a fixed pool of `SEGMENT_COUNT` Segments, each `SEGMENT_LENGTH` long, placed contiguously ahead of the Sleigh.
2. WHEN a Segment's far edge passes behind the Sleigh by more than `SEGMENT_RECYCLE_DISTANCE`, THE Track SHALL move that Segment to the far end of the pool without creating or disposing of any geometry or material.
3. WHILE the phase is `racing`, THE Track SHALL keep the distance between the Sleigh and the farthest Segment edge at or above `SEGMENT_COUNT` minus 2 multiplied by `SEGMENT_LENGTH`.
4. THE Track SHALL render each Segment with a road surface, neon edge lines, and city scenery on both sides, built from geometries and materials shared across all Segments.
5. THE Track SHALL render a night sky color and fog so that Segments appear gradually at the far end of the pool.
6. WHEN the Track recycles a Segment, THE Track SHALL reuse the existing scenery objects of that Segment, varying their placement from a seeded sequence defined in Config.
7. THE Track SHALL use warm gold and neon accent colors from Config for lights and edge lines, and use red from Config only for danger elements.

### Requirement 6: Sleigh movement and acceleration

**User Story:** As a player, I want the sleigh to accelerate on its own and respond to my steering, so that I only need to focus on steering and timing.

#### Acceptance Criteria

1. WHILE the phase is `racing`, THE Sleigh SHALL increase its forward speed by `SLEIGH_ACCELERATION` multiplied by Frame_Delta each update, up to `SLEIGH_MAX_SPEED`.
2. WHILE the phase is `racing`, THE Sleigh SHALL move laterally by `steer` multiplied by `STEER_SPEED` multiplied by Frame_Delta each update.
3. THE Sleigh SHALL keep its lateral position within the range of -`LANE_HALF_WIDTH` to `LANE_HALF_WIDTH`.
4. WHEN the Sleigh reaches a lateral limit, THE Sleigh SHALL hold its lateral position at that limit until `steer` points back toward the center.
5. WHILE the Sleigh steers, THE Sleigh SHALL tilt its model about the forward axis by an angle proportional to `steer`, up to `SLEIGH_MAX_BANK` from Config.
6. THE Sleigh SHALL produce the same lateral and forward displacement for a given total elapsed time regardless of the frame rate, within 1 percent.

### Requirement 7: Dash needle and boost system

**User Story:** As a player, I want to time my boost against a sweeping dash needle, so that skill at the redline decides my speed.

#### Acceptance Criteria

1. WHILE the phase is `racing`, THE Sleigh SHALL advance the Needle toward 1 at `NEEDLE_SWEEP_RATE` multiplied by Frame_Delta each update.
2. WHEN the Needle reaches 1, THE Sleigh SHALL reset the Needle to 0 and continue sweeping.
3. WHEN ACTION is pressed with the Needle in the Sweet_Spot, THE Sleigh SHALL add `PERFECT_BOOST_GAIN` to its speed, reset the Needle to 0, and report a Perfect_Boost event to the Run_State.
4. WHEN ACTION is pressed with the Needle below `SWEET_SPOT_MIN`, THE Sleigh SHALL add `WEAK_BOOST_GAIN` to its speed, reset the Needle to 0, and report a Weak_Boost event to the Run_State.
5. WHEN ACTION is pressed with the Needle in the Red_Zone, THE Sleigh SHALL subtract `OVERHEAT_SPEED_LOSS` from its speed, not letting speed drop below `SLEIGH_MIN_SPEED`, add `OVERHEAT_COAL_PENALTY` to the coal count in the Run_State, reset the Needle to 0, and report an Overheat event.
6. WHEN a boost or Overheat event is applied, THE Sleigh SHALL ignore further ACTION presses for `BOOST_COOLDOWN` seconds.
7. THE Sleigh SHALL limit its speed to the range `SLEIGH_MIN_SPEED` to `SLEIGH_MAX_SPEED` plus `BOOST_OVERSHOOT`, and decay any speed above `SLEIGH_MAX_SPEED` back to `SLEIGH_MAX_SPEED` at `BOOST_DECAY_RATE`.
8. THE Sleigh SHALL classify every Needle value from 0 to 1 into exactly one of Weak_Boost, Perfect_Boost, or Overheat using the Config boundaries, with `SWEET_SPOT_MIN` and `SWEET_SPOT_MAX` as the only classification thresholds.
9. THE Sleigh SHALL apply no boost or Overheat effect while the phase is `menu` or `done`.

### Requirement 8: HUD

**User Story:** As a player, I want a dash gauge and run readouts, so that I can read the needle and my remaining time at a glance.

#### Acceptance Criteria

1. THE HUD SHALL display a needle gauge that shows the current Needle position, with the Sweet_Spot and Red_Zone visibly marked and the Red_Zone drawn in red.
2. THE HUD SHALL display the current speed, the remaining List_Timer time in minutes and seconds, and the coal count.
3. WHILE the phase is `racing`, THE HUD SHALL refresh the Needle position, speed, and timer once per rendered frame.
4. WHEN a Perfect_Boost event occurs, THE HUD SHALL show a gold "PERFECT" flash lasting `HUD_FLASH_DURATION` seconds.
5. WHEN an Overheat event occurs, THE HUD SHALL show a red "OVERHEAT" flash lasting `HUD_FLASH_DURATION` seconds.
6. THE HUD SHALL provide an on-screen ACTION button that is visible on touch devices and wired to Input.
7. THE HUD SHALL be the only module that writes to DOM HUD elements.
8. THE HUD SHALL avoid allocating new objects or strings on frames where displayed values are unchanged.

### Requirement 9: Run flow and timer

**User Story:** As a player, I want a clear menu, race, and game-over flow, so that I can start, finish, and restart a run quickly.

#### Acceptance Criteria

1. WHEN the Game finishes loading, THE State_Machine SHALL enter the `menu` phase and THE HUD SHALL show the game title and a start prompt.
2. WHEN ACTION is pressed while the phase is `menu`, THE State_Machine SHALL enter the `racing` phase, reset the Run_State, and set the List_Timer to the Config run duration.
3. WHILE the phase is `racing`, THE State_Machine SHALL decrease the List_Timer by Frame_Delta each update.
4. WHEN the List_Timer reaches 0, THE State_Machine SHALL enter the `done` phase and THE HUD SHALL show a game-over panel with the final distance, the Perfect_Boost count, the coal count, and the high score.
5. WHEN ACTION is pressed while the phase is `done` and at least `RESTART_LOCKOUT` seconds have passed since entering `done`, THE State_Machine SHALL return to the `menu` phase.
6. WHEN the run ends, THE State_Machine SHALL write the run score to localStorage under a single key if it exceeds the stored high score.
7. IF localStorage is unavailable or throws, THEN THE State_Machine SHALL continue the run with an in-memory high score and log no console error.
8. WHILE the phase is `menu` or `done`, THE Track SHALL keep scrolling slowly at `MENU_SCROLL_SPEED` so that the scene is not frozen.
9. THE State_Machine SHALL expose `update(dt, state)` calls to gameplay modules in a fixed order each frame, with gameplay modules not reaching into each other's internals.

### Requirement 10: Game loop, rendering, and performance

**User Story:** As a player on a mid-range phone, I want smooth rendering at 60 fps, so that timing the boost feels fair.

#### Acceptance Criteria

1. THE Main SHALL own the game loop using `requestAnimationFrame` and pass Frame_Delta to every `update(dt, state)` call.
2. IF Frame_Delta exceeds `MAX_FRAME_DELTA`, THEN THE Main SHALL clamp Frame_Delta to `MAX_FRAME_DELTA` before calling updates.
3. WHEN the browser window is resized or the device orientation changes, THE Main SHALL resize the renderer and update the camera aspect ratio.
4. THE Main SHALL cap the renderer pixel ratio at the Config pixel ratio cap.
5. THE Main SHALL use at most one directional light, with a shadow map no larger than `SHADOW_MAP_SIZE` from Config, or blob shadows with no shadow map.
6. THE Game SHALL allocate no new objects, vectors, or arrays inside the per-frame update path of the Main, Sleigh, Track, and HUD modules once the first frame has rendered.
7. WHEN the tab becomes hidden, THE Main SHALL pause updates and WHEN the tab becomes visible, THE Main SHALL resume without applying the hidden duration as Frame_Delta.
8. THE Game SHALL keep total shipped assets under 10 MB and use no texture larger than 1024 pixels on either side.
9. WHEN a complete run executes on desktop Chrome, THE Game SHALL produce no console errors.

### Requirement 11: Camera

**User Story:** As a player, I want a chase camera behind the sleigh, so that I can see the track ahead.

#### Acceptance Criteria

1. WHILE the phase is `racing`, THE Main SHALL place the camera behind and above the Sleigh at the offsets `CAMERA_BACK` and `CAMERA_HEIGHT` from Config, looking at a point `CAMERA_LOOK_AHEAD` ahead of the Sleigh.
2. WHILE the phase is `racing`, THE Main SHALL move the camera's lateral position toward the Sleigh's lateral position by a fraction `CAMERA_FOLLOW_LERP` of the remaining distance per update, scaled by Frame_Delta.
3. WHILE the phase is `racing`, THE Main SHALL widen the camera field of view in proportion to speed, up to `CAMERA_FOV_MAX` degrees.
4. WHILE the phase is `menu` or `done`, THE Main SHALL hold the camera at the menu camera pose defined in Config.

### Requirement 12: Deployment readiness

**User Story:** As a contest entrant, I want a build that deploys as a static site, so that judges can play the same build on a phone.

#### Acceptance Criteria

1. WHEN `npm run build` completes, THE Game SHALL produce a `dist/` directory that runs from any static host.
2. THE Game SHALL resolve `sleigh.glb` and other assets using a path relative to the site base, so that the build works from a repository subpath on GitHub Pages.
3. THE Game SHALL set a viewport meta tag that disables page zoom on the game page.
