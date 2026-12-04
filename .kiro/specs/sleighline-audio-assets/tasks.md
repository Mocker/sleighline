# Implementation Plan: sleighline-audio-assets

## Overview

Implementation language: TypeScript (Vite + Vitest + fast-check). The plan adds `src/music.ts`, extends `src/config.ts`, `src/audio.ts`, `src/main.ts`, and `scripts/check-assets.mjs`, and updates `ASSETS.md`, `README.md`, and `.kiro/steering/structure.md`. `state.ts` and `hud.ts` are not changed. Property tests start at `tests/properties/property74.test.ts` because `property39`-`property73` are reserved by `sleighline-game-systems`.

## Scope Flags

This spec supersedes the "no external assets" flag of `sleighline-game-systems` for audio files only. No voice clips, no new inputs, no new HUD controls. The sting file is named `string-gameover.mp3`, as saved by the author.

## Tasks

- [x] 1. Spec documents, asset check, and ledger
  - Create this spec folder; verify the three MP3s exist; add three `ASSETS.md` ledger rows (Google AI Pro, licensed to the author)
  - Extend `scripts/check-assets.mjs` with an exported `checkAudioAssets` (existence, size limit, ledger row) and unit tests
  - _Requirements: 1.1, 1.2, 1.3, 1.4_

- [x] 2. Config constants and guards
  - Add `MUSIC_TRACKS`, `MUSIC_VOLUME`, `STING_VOLUME`, `MUSIC_FADE_SECONDS` and load-time guards to `src/config.ts`
  - Add guard tests to `tests/unit/config.test.ts`
  - _Requirements: 5.1, 5.2_

- [x] 3. Pure music logic in `src/music.ts`
  - [x] 3.1 Implement `musicTargetFor` and `fadeToward`
    - _Requirements: 2.8, 4.1, 4.2, 4.3_
  - [x]* 3.2 Property test: every valid phase maps to exactly one track
    - **Property 1** in `tests/properties/property74.test.ts`
  - [x]* 3.3 Property test: fadeToward stays in range and never returns NaN
    - **Property 2** in `tests/properties/property75.test.ts`
  - [x]* 3.4 Property test: fadeToward moves toward the target without overshoot
    - **Property 3** in `tests/properties/property76.test.ts`

- [x] 4. Music player
  - [x] 4.1 Implement `createMusic`, `updateMusic`, `setMusicPaused`
    - Streaming elements, gain nodes, priming, restart rules, sting once, silent failure, no per-frame allocation
    - _Requirements: 2.1-2.7, 3.1, 3.3, 3.5, 3.6, 5.4_
  - [x] 4.2 Unit tests with fake `AudioContext` and elements
    - _Requirements: 2.1-2.7, 3.5, 3.6_
  - [x]* 4.3 Property test: the sting plays at most once per run end
    - **Property 4** in `tests/properties/property77.test.ts`
  - [x]* 4.4 Property test: music output is zero while muted
    - **Property 5** in `tests/properties/property78.test.ts`

- [x] 5. Integrate into `src/audio.ts`
  - Add `music` to `AudioState`; create it in `unlock`; run the music update before the sfx early returns; add `setPageHidden`
  - Unit tests in `tests/unit/audio.test.ts`
  - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.7_

- [x] 6. Wire `src/main.ts`
  - Call `setPageHidden` from the existing `visibilitychange` handler
  - Manual play-test checklist is in the Notes below
  - _Requirements: 3.5_

- [x] 7. Build, docs, and verification
  - Update `structure.md` and `README.md`; run `npm run verify`; confirm `dist/assets/audio/` holds the three files
  - _Requirements: 5.3, 5.5_

## Notes

- Manual play-test checklist (cannot be run by a coding agent): menu music starts after the first tap or key; gameplay music starts with the run and restarts on each new run; the sting plays once at game over while gameplay fades out; menu music returns on restart; the SOUND toggle silences music and keeps sound effects working when turned back on; switching tabs pauses and resumes; check iOS Safari and Android Chrome.
- Tasks marked with `*` are optional property tests.
