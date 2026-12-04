# Requirements Document

## Introduction

This feature adds the gameplay systems on top of the existing SLEIGHLINE core loop (sleigh movement, rhythmic boost, track, HUD, run state machine): chimney deliveries with a present-drop animation, bell and candy cane pickups with a rhythm multiplier, drone obstacles with screen shake, ice patches that reduce steering authority, extended scoring, the List timer and game-over flow with a NICE™ results line, and WebAudio sound effects with a mute toggle.

The player keeps exactly two gameplay inputs: steering and one ACTION button. The mute toggle is a UI control, not a gameplay input. ACTION drops a present while a delivery window is active and otherwise performs the existing boost. All tuning values live in `src/config.ts`. This feature creates three new modules, which do not yet exist in `src`: `pickups.ts` (bells, candy canes, chimney markers), `obstacles.ts` (drones, ice patches, collision), and `audio.ts` (WebAudio only). Run flow stays in the existing `state.ts` and DOM updates stay only in the existing `hud.ts`, following the layout in `.kiro/steering/structure.md`.

Out of scope: new track types, difficulty levels, extra vehicles, a third input, and external assets (images, audio files, models).

## Glossary

- **Game**: The SLEIGHLINE browser application.
- **Sleigh**: The player-controlled vehicle defined in `src/sleigh.ts`.
- **Run**: One play session from the `racing` phase start until the `done` phase.
- **RunState**: The run state object in `src/state.ts`.
- **ACTION**: The single action input shared by keyboard, mouse, and touch.
- **Steer_Input**: The horizontal steering input shared by keyboard, mouse, and touch.
- **Config**: The module `src/config.ts`, which holds all tuning constants.
- **Track_Distance**: The Sleigh position along the track, measured in world units on the track's longitudinal axis.
- **Lane_Offset**: The Sleigh lateral position relative to the road center. Negative values are left of center, positive values are right of center.
- **Chimney**: A marked delivery target placed beside the road on the left or right side.
- **Chimney_Side**: The side of the road (left or right of center) on which a Chimney stands.
- **Delivery_Window**: The condition in which a Chimney is deliverable: the Sleigh Track_Distance is within `DELIVERY_WINDOW_HALF_LENGTH` of the Chimney Track_Distance and the Sleigh Lane_Offset is on the Chimney_Side with an absolute value of at least `DELIVERY_LATERAL_THRESHOLD`.
- **Delivery_Window_Active**: The state in which at least one undelivered Chimney satisfies the Delivery_Window.
- **Drop**: The action of releasing a present at a Chimney, triggered by ACTION while Delivery_Window_Active.
- **Delivery**: A Drop that marks an undelivered Chimney as delivered.
- **Pickup**: A bell or a candy cane collectible.
- **Bell**: A Pickup that adds to the boost refill and the multiplier.
- **Candy_Cane**: A Pickup that adds to the boost refill and the multiplier with a different score value than the Bell.
- **Multiplier**: The rhythm multiplier in RunState, an integer of at least 1, applied only to Delivery and Pickup scores.
- **Obstacle**: A Drone or an Ice_Patch.
- **Drone**: A red obstacle that, on collision, resets the Multiplier, briefly slows the Sleigh, shakes the screen, and starts Invulnerability.
- **Ice_Patch**: A road hazard that, while the Sleigh is on it, reduces Sleigh steering authority. An Ice_Patch has no effect on Score, Multiplier, or speed.
- **Invulnerability**: A timed state after a Drone hit during which further Drone collisions have no effect. Invulnerability does not affect Ice_Patch steering.
- **Screen_Shake**: A brief camera or viewport offset effect triggered by a Drone hit, defined by a duration and a magnitude in Config.
- **Present_Fall_Animation**: A short animation of a present falling from the Sleigh onto the target Chimney after a Drop.
- **Drop_State**: The gold pulsing visual state of the ACTION button on the HUD shown while Delivery_Window_Active is true.
- **Mute_Toggle**: A HUD control located in a screen corner that switches all Audio_System output on or off.
- **NICE_Line**: The results line on the game-over screen that reads `NAUGHTY — and proud` or `PENDING` depending on whether the delivery count reaches a Config threshold.
- **First_Interaction**: The first keyboard, mouse, or touch input event received by the Game after page load.
- **Boost_Cooldown**: The interval after a boost or Drop during which ACTION does not trigger another boost.
- **List_Timer**: The countdown `RunState.timeRemaining` that ends the Run at zero.
- **HUD**: The heads-up display managed by `src/hud.ts`.
- **Audio_System**: The module `src/audio.ts` that generates sound with the WebAudio API.
- **Score**: The final integer score computed by `computeScore` in `src/state.ts`.
- **Verify_Script**: The command `npm run verify`, which runs `tsc --noEmit`, `vitest --run`, `check:source`, `check:assets`, `vite build`, and `check:subpath`.

## Requirements

### Requirement 1: Chimney Deliveries

**User Story:** As a player, I want to drop presents on marked chimneys by pressing ACTION, so that I earn the primary score through deliveries.

#### Acceptance Criteria

1. THE Game SHALL place Chimneys along the track at Track_Distance positions and Chimney_Side values generated deterministically from a seed defined in Config.
2. THE Game SHALL render a visible chimney marker at each Chimney position.
3. WHEN the Sleigh Track_Distance is within `DELIVERY_WINDOW_HALF_LENGTH` of an undelivered Chimney and the Sleigh Lane_Offset is on the Chimney_Side with an absolute value of at least `DELIVERY_LATERAL_THRESHOLD`, THE Game SHALL set Delivery_Window_Active to true.
4. WHILE Delivery_Window_Active is true, WHEN ACTION is pressed, THE Game SHALL perform a Drop and SHALL NOT perform a boost.
5. WHEN a Drop occurs while the Delivery_Window of an undelivered Chimney is satisfied, THE Game SHALL mark that Chimney as delivered and increment the delivery count in RunState by 1.
6. WHEN a Drop occurs, THE Game SHALL start a Boost_Cooldown of `DROP_BOOST_COOLDOWN` seconds.
7. WHILE Delivery_Window_Active is false, WHEN ACTION is pressed, THE Game SHALL apply the existing boost behavior.
8. WHEN two undelivered Chimneys satisfy the Delivery_Window at the same time, THE Game SHALL deliver only the Chimney with the smaller absolute longitudinal distance to the Sleigh per Drop.
9. THE Game SHALL deliver each Chimney at most once per Run.
10. WHILE Delivery_Window_Active is true, THE HUD SHALL display a drop prompt.
11. WHILE Delivery_Window_Active is true, THE HUD SHALL display the ACTION button in Drop_State, with a gold color and a pulsing animation.
12. WHILE Delivery_Window_Active is false, THE HUD SHALL display the ACTION button without Drop_State.
13. WHEN a Drop occurs, THE Game SHALL play the Present_Fall_Animation from the Sleigh onto the target Chimney with a duration of `PRESENT_FALL_DURATION` seconds.
14. THE Game SHALL render the Present_Fall_Animation without allocating new objects per frame.
15. THE Config SHALL define `DELIVERY_WINDOW_HALF_LENGTH`, `DELIVERY_LATERAL_THRESHOLD`, `DROP_BOOST_COOLDOWN`, `PRESENT_FALL_DURATION`, the chimney spacing, and the chimney seed.

### Requirement 2: Pickups and Multiplier

**User Story:** As a player, I want bells and candy canes on the racing line to refill my boost and grow a rhythm multiplier, so that clean driving is rewarded.

#### Acceptance Criteria

1. THE Game SHALL place Bells and Candy_Canes along the track at positions generated deterministically from a seed defined in Config.
2. WHEN the Sleigh overlaps an uncollected Pickup within `PICKUP_COLLECT_RADIUS`, THE Game SHALL mark the Pickup as collected and remove the Pickup from view.
3. WHEN a Bell is collected, THE Game SHALL add `SCORE_BELL` multiplied by the Multiplier to RunState score accumulation.
4. WHEN a Candy_Cane is collected, THE Game SHALL add `SCORE_CANDY_CANE` multiplied by the Multiplier to RunState score accumulation.
5. WHEN a Pickup is collected, THE Game SHALL increase the Multiplier by 1, up to a maximum of `MULTIPLIER_MAX`.
6. WHEN a Pickup is collected, THE Game SHALL refill the boost resource by `PICKUP_BOOST_REFILL`.
7. WHEN a Pickup is collected, THE Game SHALL set `RunState.lastEvent` to `pickup` for that frame.
8. WHEN a Delivery occurs, THE Game SHALL add `SCORE_DELIVERY` multiplied by the Multiplier to RunState score accumulation.
9. THE Game SHALL leave the Multiplier unchanged by Delivery.
10. THE Config SHALL define `SCORE_BELL`, `SCORE_CANDY_CANE`, `SCORE_DELIVERY`, `PICKUP_COLLECT_RADIUS`, `PICKUP_BOOST_REFILL`, and `MULTIPLIER_MAX`.

### Requirement 3: Obstacles

**User Story:** As a player, I want drones to threaten my streak and ice to make steering slippery, so that driving carefully matters.

#### Acceptance Criteria

1. THE Game SHALL place Drones and Ice_Patches along the track at positions generated deterministically from a seed defined in Config.
2. WHEN the Sleigh collides with a Drone while Invulnerability is inactive, THE Game SHALL reset the Multiplier to 1, reduce the Sleigh speed by `DRONE_SPEED_LOSS` (not below `SLEIGH_MIN_SPEED`), start Invulnerability for `INVULNERABILITY_DURATION` seconds, start Screen_Shake, and set `RunState.lastEvent` to `drone`.
3. WHILE the Sleigh is on an Ice_Patch, THE Game SHALL multiply Sleigh steering authority by `ICE_STEERING_FACTOR`, a value below 1.
4. WHILE the Sleigh is on an Ice_Patch, THE Game SHALL leave Score, Multiplier, Sleigh speed, and `RunState.lastEvent` unchanged by the Ice_Patch.
5. WHILE Invulnerability is active, THE Game SHALL ignore Drone collisions.
6. WHILE the Sleigh is on an Ice_Patch and Invulnerability is active, THE Game SHALL apply `ICE_STEERING_FACTOR` to Sleigh steering authority.
7. WHILE Invulnerability is active, THE HUD SHALL display a visible invulnerability indicator.
8. WHEN Invulnerability reaches zero remaining seconds, THE Game SHALL set Invulnerability to inactive.
9. WHEN Screen_Shake starts, THE Game SHALL apply the shake for `SHAKE_DURATION` seconds with a maximum offset of `SHAKE_MAGNITUDE`, driven by RunState and applied through the HUD or render layer.
10. WHEN the Screen_Shake duration elapses, THE Game SHALL restore the unshaken view offset of zero.
11. THE Game SHALL compute Screen_Shake and Ice_Patch steering without allocating new objects per frame.
12. THE Game SHALL determine Obstacle collisions using fixed-size collision extents defined in Config, independent of rendering.
13. THE Config SHALL define `DRONE_SPEED_LOSS`, `INVULNERABILITY_DURATION` (default 1 second), `ICE_STEERING_FACTOR`, `SHAKE_DURATION`, `SHAKE_MAGNITUDE`, the Drone and Ice_Patch collision extents, and the obstacle seed.

### Requirement 4: Scoring

**User Story:** As a player, I want a clear final score, so that I can compare runs.

#### Acceptance Criteria

1. THE Game SHALL compute Score as the rounded sum of the existing distance component, the Perfect Boost bonus, the Delivery score, and the Pickup score, minus the coal penalty, floored at 0.
2. THE Game SHALL apply the Multiplier only to Delivery and Pickup score amounts, and not to the distance component, the Perfect Boost bonus, or the coal penalty.
3. THE `computeScore` function SHALL accept RunState fields `distanceTraveled`, `perfectCount`, `coal`, and the accumulated Delivery and Pickup score, and SHALL return a non-negative integer.
4. WHEN a Run starts, THE Game SHALL reset the Multiplier to 1, the accumulated Delivery and Pickup score to 0, the delivery count to 0, the Invulnerability state to inactive, and all Chimney, Pickup, and Obstacle states to their initial state.
5. IF the inputs to `computeScore` include a non-finite value, THEN THE `computeScore` function SHALL return 0.
6. THE Game SHALL keep all existing property tests and unit tests for `computeScore` passing when called with only `distanceTraveled`, `perfectCount`, and `coal`.
7. WHEN the Run ends, THE Game SHALL compare Score with the stored high score and persist the larger value using the existing high score behavior.

### Requirement 5: Timer and Game Over

**User Story:** As a player, I want a List timer and a game-over screen, so that each run has a clear start and end.

#### Acceptance Criteria

1. WHILE the phase is `racing`, THE Game SHALL decrease the List_Timer by the frame delta each frame.
2. WHEN the List_Timer reaches 0 or below, THE Game SHALL change the phase to `done`, compute Score, and stop Obstacle, Pickup, and Delivery processing.
3. WHILE the phase is `done`, THE HUD SHALL display the final Score, the high score, the delivery count, and the maximum Multiplier reached during the Run.
4. WHEN a new high score is set, THE HUD SHALL display a new-high-score indicator on the game-over screen.
5. WHILE the phase is `done` and the restart lockout has not elapsed, THE Game SHALL ignore ACTION for restarting.
6. WHEN the phase is `done`, the restart lockout has elapsed, and ACTION is pressed, THE Game SHALL return to the `menu` phase.
7. WHILE the phase is `racing`, THE HUD SHALL display the current Multiplier, the delivery count, and the List_Timer.
8. WHILE the phase is `done`, THE HUD SHALL display the NICE_Line as `NAUGHTY — and proud` WHEN the delivery count is at least `NICE_DELIVERY_THRESHOLD`, and as `PENDING` WHEN the delivery count is below `NICE_DELIVERY_THRESHOLD`.
9. THE Config SHALL define `NICE_DELIVERY_THRESHOLD`.
10. THE Game SHALL extend `RunState.lastEvent` to the values `perfect`, `overheat`, `pickup`, `delivery`, `drone`, and `null`, with at most one value set per frame.
11. IF more than one event occurs in the same frame, THEN THE Game SHALL set `lastEvent` to the highest-priority event in the order `drone`, `overheat`, `delivery`, `perfect`, `pickup`.

### Requirement 6: WebAudio Sound

**User Story:** As a player, I want sound effects, so that the game feels responsive without any audio files.

#### Acceptance Criteria

1. THE Audio_System SHALL generate every sound with the WebAudio API and SHALL load no audio files.
2. WHEN a Perfect Boost, overheat, pickup, Delivery, or drone hit occurs, THE Audio_System SHALL play a distinct sound for that event (Perfect Boost whoosh, overheat buzz, pickup bell jingle, delivery chime, drone-hit thud).
3. WHEN First_Interaction occurs, THE Audio_System SHALL create or resume the audio context.
4. THE Audio_System SHALL create no audio context and play no sound before First_Interaction.
5. IF the browser does not support WebAudio or the audio context cannot start, THEN THE Audio_System SHALL disable sound and the Game SHALL continue the Run without errors.
6. THE Audio_System SHALL limit each sound to a duration of at most `AUDIO_MAX_SOUND_DURATION` seconds defined in Config.
7. WHEN the phase is not `racing`, THE Audio_System SHALL play no gameplay event sounds.
8. THE Audio_System SHALL read sound frequencies, durations, and volume from Config.
9. THE HUD SHALL display the Mute_Toggle in a corner of the screen.
10. WHEN the Mute_Toggle is activated, THE Audio_System SHALL switch between muted and unmuted output, and THE HUD SHALL display the current mute state on the Mute_Toggle.
11. WHILE the Audio_System is muted, THE Audio_System SHALL play no sound.

### Requirement 7: Structure and Verification

**User Story:** As a developer, I want the new systems to follow the project structure, so that the code stays maintainable and verifiable.

#### Acceptance Criteria

1. THE Game SHALL create the new modules `src/pickups.ts`, `src/obstacles.ts`, and `src/audio.ts`, and SHALL implement Chimney, bell, and candy cane logic in `src/pickups.ts`, Obstacle logic and collision in `src/obstacles.ts`, and sound in `src/audio.ts`.
2. THE Game SHALL perform all DOM updates in `src/hud.ts`.
3. THE Game SHALL define all tuning values, seeds, windows, scores, and sound parameters in `src/config.ts`.
4. THE `src/pickups.ts`, `src/obstacles.ts`, and `src/audio.ts` modules SHALL expose an `update(dt, state)` style function and SHALL NOT access the internals of other gameplay modules.
5. THE `src/state.ts` module SHALL call the new module updates in a fixed order after the sleigh update and before the HUD update.
6. THE Game SHALL accept exactly two gameplay inputs, Steer_Input and ACTION, on keyboard, mouse, and touch. The Mute_Toggle is a HUD UI control, not a gameplay input, and does not count toward this limit.
7. WHEN the Verify_Script runs on the completed feature, THE Verify_Script SHALL exit with code 0.
8. THE `.kiro/steering/structure.md` file SHALL list every new module added by this feature.
9. THE Game SHALL use no external image, audio, or model assets added by this feature.
10. THE Game SHALL run from start to game over without console errors.
11. THE Game SHALL perform no per-frame object, array, or string allocations in the racing update and render paths of the new modules.
12. WHEN a Run of 2 to 3 minutes is played on a desktop browser and on a mobile browser, THE Game SHALL complete the Run with zero console errors.
