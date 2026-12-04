# Design Document

## Overview

A new module `src/music.ts` plays three recorded tracks through the existing shared `AudioContext`. `src/audio.ts` owns the module's lifetime (create on `unlock`, update every frame, mute, tab visibility). `state.ts` and `hud.ts` are unchanged. `src/main.ts` gains one call in its existing `visibilitychange` handler.

## Architecture

```mermaid
flowchart LR
  RS[RunState.phase] --> T[musicTargetFor]
  T --> M[music.ts player]
  U[unlock on first input] --> M
  Mute[audio.muted] --> M
  Vis[tab visibility] --> M
  M --> G[GainNode per track] --> Ctx[AudioContext.destination]
```

Per-frame order in `state.ts` is unchanged: sleigh, pickups, obstacles, audio, track, hud. `audio.update` now runs the music update first, then the existing sound-effect path with its early returns for `muted` and non-`racing` phases.

## Design decisions

- **Streaming elements, not decoded buffers.** One `HTMLAudioElement` per track routed with `createMediaElementSource` into a `GainNode`. A decoded 2:30 stereo track costs about 50 MB of memory, which is too much on phones. The cost is a possible tiny gap at the loop point, which is accepted.
- **Gain nodes for fades and mute.** iOS Safari ignores `HTMLMediaElement.volume`, so all level changes go through `GainNode.gain`.
- **Elements are created after First_Interaction**, from `unlock`. At that point each element is primed with a `play()` then `pause()` inside the user gesture, which unlocks it on iOS. This is best effort and cannot be tested without a device.
- **Failure is silent.** A load `error` event marks a track `broken` for good. A rejected `play()` marks it `blocked` until the next phase change. Neither is retried every frame.
- **The sting file is named `string-gameover.mp3`** (the name the author saved). The name lives only in `MUSIC_TRACKS`.

## Components and Interfaces

### `src/config.ts` additions

```typescript
export const MUSIC_TRACKS = {
  menu: 'assets/audio/music-menu.mp3',
  gameplay: 'assets/audio/music-gameplay.mp3',
  sting: 'assets/audio/string-gameover.mp3',
} as const;
export const MUSIC_VOLUME = 0.3;
export const STING_VOLUME = 0.5;
export const MUSIC_FADE_SECONDS = 1;
```

Load-time guards: both volumes in (0, 1], `MUSIC_FADE_SECONDS > 0`.

### `src/music.ts` (new)

```typescript
export type MusicTrackId = 'menu' | 'gameplay' | 'sting';
export function musicTargetFor(phase: Phase): MusicTrackId | null;
export function fadeToward(current: number, target: number, dt: number, fadeSeconds?: number): number;

export interface MusicDeps {
  createElement: (url: string) => HTMLAudioElement; // default: new Audio(url)
  resolveUrl: (path: string) => string;              // default: assetUrl
}
export function createMusic(ctx: MusicContext, deps?: MusicDeps): MusicState;
export function updateMusic(dt: number, phase: Phase, music: MusicState, muted: boolean): void;
export function setMusicPaused(music: MusicState, paused: boolean): void;
```

`MusicContext` is `Pick<AudioContext, 'createGain' | 'createMediaElementSource' | 'destination'>`, so tests pass a fake without touching `src`.

`updateMusic` is a no-op while paused. On a phase change it applies the transition rules (restart gameplay on `racing`, start the sting at level 1 on `done`, clear `blocked` flags). Each frame it moves each track's `level` toward 1 (the target track) or 0 with `fadeToward`, starts a track whose desired level is above 0 and that is not playing, and pauses a track whose level reached 0. A gain value is written only when it changed.

### `src/audio.ts` changes

- `AudioState` gains `music: MusicState | null`.
- `unlock` creates the music once the context exists (inside `try/catch`, failure leaves `music: null`).
- `update` returns early only when not unlocked or `ctx` is null, then updates music, then returns early on `muted` or non-`racing` phases as before.
- New `setPageHidden(state, hidden)` forwards to `setMusicPaused`.

### `src/main.ts` change

The existing `visibilitychange` handler also calls `setPageHidden(audio, document.hidden)`.

## Error Handling

- `AudioContext`, element creation, `play()`, `pause()`, and `currentTime` writes are wrapped so nothing throws out of `update`.
- No console output on failure (matches Requirement 7.10 of game-systems).

## Testing Strategy

Fake `AudioContext` and fake audio elements (the vitest environment has none). Unit tests in `tests/unit/music.test.ts`, `tests/unit/audio.test.ts`, and extra config guard tests. Property tests continue the numbering after the game-systems reservation (`property39`-`property73`), starting at `property74.test.ts`, tagged `Feature: sleighline-audio-assets, Property N: <title>` and run at 100+ iterations.

## Correctness Properties

### Property 1: Every valid phase maps to exactly one track
For each of `menu`, `racing`, `done`, `musicTargetFor` returns exactly one distinct Track. **Validates: Requirements 2.1, 2.2, 2.3, 2.8**

### Property 2: fadeToward stays in range and never returns NaN
For any numbers (including non-finite) `fadeToward` returns a finite value in [0, 1]. **Validates: Requirements 4.1, 4.2**

### Property 3: fadeToward moves toward the target without overshoot
For finite `current`, `target` in [0, 1] and `dt > 0`, the result lies between `current` and `target`, and repeated steps totalling `MUSIC_FADE_SECONDS` reach the target. **Validates: Requirements 4.3**

### Property 4: The sting plays at most once per run end
For any sequence of phases and frame times, the number of sting starts equals the number of transitions into `done`. **Validates: Requirements 2.3, 2.4**

### Property 5: Music output is zero while muted
For any phase sequence, every track gain value written while `muted` is true is 0. **Validates: Requirements 3.3**
