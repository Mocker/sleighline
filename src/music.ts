// Recorded music: a menu loop, a gameplay loop, and a one-shot game-over sting.
// Each track is a streaming <audio> element routed through the shared AudioContext
// into its own GainNode. Fades and mute use the gain node because iOS Safari ignores
// HTMLMediaElement.volume. Elements are created by audio.ts on First_Interaction, never
// at import time. Every failure (missing file, blocked play, odd frame time) leaves the
// affected track silent; nothing here throws, and the per-frame update does not allocate.
import { MUSIC_FADE_SECONDS, MUSIC_TRACKS, MUSIC_VOLUME, STING_VOLUME } from './config';
import { assetUrl } from './sleigh';
import type { Phase } from './state';

export type MusicTrackId = keyof typeof MUSIC_TRACKS;

/** The slice of AudioContext this module uses, so tests can pass a fake. */
export type MusicContext = Pick<AudioContext, 'createGain' | 'createMediaElementSource' | 'destination'>;

export interface MusicDeps {
  createElement: (url: string) => HTMLAudioElement;
  resolveUrl: (path: string) => string;
}

export interface MusicTrack {
  readonly id: MusicTrackId;
  element: HTMLAudioElement | null;
  gain: GainNode | null;
  /** Peak gain when the fade level is 1. */
  readonly volume: number;
  /** Fade level in [0, 1]. */
  level: number;
  /** Last gain value written to the node. */
  applied: number;
  /** True from the moment play() is requested until the track is paused by us. */
  playing: boolean;
  /** play() was rejected; not retried until the next phase change. */
  blocked: boolean;
  /** The file failed to load or the element could not be built; permanently silent. */
  broken: boolean;
}

export interface MusicState {
  readonly tracks: MusicTrack[];
  readonly byId: Record<MusicTrackId, MusicTrack>;
  prevPhase: Phase | null;
  /** True while the page is hidden. */
  paused: boolean;
}

const TRACK_IDS: readonly MusicTrackId[] = ['menu', 'gameplay', 'sting'];

const DEFAULT_DEPS: MusicDeps = {
  createElement: (url) => new Audio(url),
  resolveUrl: (path) => assetUrl(path),
};

/** The one Track that belongs to a phase, or null for an unknown phase. */
export function musicTargetFor(phase: Phase): MusicTrackId | null {
  switch (phase) {
    case 'menu':
      return 'menu';
    case 'racing':
      return 'gameplay';
    case 'done':
      return 'sting';
    default:
      return null;
  }
}

function clamp01(v: number): number {
  return Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0;
}

/**
 * Moves `current` toward `target` by dt / fadeSeconds without overshooting. Always returns a
 * finite value in [0, 1]. A non-finite or non-positive dt leaves `current` (clamped) unchanged.
 */
export function fadeToward(current: number, target: number, dt: number, fadeSeconds: number = MUSIC_FADE_SECONDS): number {
  const from = clamp01(current);
  const to = clamp01(target);
  if (!Number.isFinite(dt) || dt <= 0 || !(fadeSeconds > 0)) return from;
  const step = dt / fadeSeconds;
  return from < to ? Math.min(to, from + step) : Math.max(to, from - step);
}

function isAbort(e: unknown): boolean {
  return typeof e === 'object' && e !== null && (e as { name?: unknown }).name === 'AbortError';
}

function pauseElement(el: HTMLAudioElement): void {
  try {
    el.pause();
  } catch {
    /* a failed pause leaves nothing to clean up */
  }
}

function requestPlay(t: MusicTrack): void {
  if (t.element === null) return;
  try {
    const result: Promise<void> | undefined = t.element.play();
    if (result !== undefined && typeof result.catch === 'function') {
      result.catch((e: unknown) => {
        if (isAbort(e)) return; // interrupted by our own pause(); not a failure
        t.blocked = true;
        t.playing = false;
      });
    }
  } catch {
    t.blocked = true;
    t.playing = false;
  }
}

/** Unlocks an element inside the user gesture (iOS): play then pause, ignoring the result. */
function prime(el: HTMLAudioElement): void {
  try {
    const result: Promise<void> | undefined = el.play();
    if (result !== undefined && typeof result.catch === 'function') result.catch(() => {});
    el.pause();
  } catch {
    /* priming is best effort */
  }
}

function buildTrack(id: MusicTrackId, ctx: MusicContext, deps: MusicDeps): MusicTrack {
  const t: MusicTrack = {
    id,
    element: null,
    gain: null,
    volume: id === 'sting' ? STING_VOLUME : MUSIC_VOLUME,
    level: 0,
    applied: 0,
    playing: false,
    blocked: false,
    broken: false,
  };
  try {
    const element = deps.createElement(deps.resolveUrl(MUSIC_TRACKS[id]));
    element.loop = id !== 'sting';
    element.preload = 'auto';
    const gain = ctx.createGain();
    gain.gain.value = 0;
    ctx.createMediaElementSource(element).connect(gain);
    gain.connect(ctx.destination);
    element.addEventListener('error', () => {
      t.broken = true;
      t.playing = false;
    });
    t.element = element;
    t.gain = gain;
    prime(element);
  } catch {
    t.broken = true;
  }
  return t;
}

/** Builds all three tracks (silent, primed). Call once, from inside the First_Interaction handler. */
export function createMusic(ctx: MusicContext, deps: MusicDeps = DEFAULT_DEPS): MusicState {
  const tracks = TRACK_IDS.map((id) => buildTrack(id, ctx, deps));
  return {
    tracks,
    byId: { menu: tracks[0], gameplay: tracks[1], sting: tracks[2] },
    prevPhase: null,
    paused: false,
  };
}

/** Stops the track, rewinds it, and sets its fade level so it can start fresh. */
function resetTrack(t: MusicTrack, level: number): void {
  if (t.element === null) return;
  if (t.playing) pauseElement(t.element);
  try {
    t.element.currentTime = 0;
  } catch {
    /* some browsers refuse to seek before metadata loads; the track then starts where it is */
  }
  t.playing = false;
  t.level = level;
}

function enterPhase(m: MusicState, phase: Phase): void {
  m.prevPhase = phase;
  for (let i = 0; i < m.tracks.length; i++) m.tracks[i].blocked = false;
  const target = musicTargetFor(phase);
  if (target === null) return;
  const t = m.byId[target];
  if (target === 'sting') resetTrack(t, 1); // the sting starts at full level, once per run end
  else if (target === 'gameplay' || !t.playing) resetTrack(t, 0); // every run starts the loop over
}

/** Advances fades, starts and stops tracks for `phase`, and applies gains. Call once per frame. */
export function updateMusic(dt: number, phase: Phase, m: MusicState, muted: boolean): void {
  if (m.paused) return;
  if (phase !== m.prevPhase) enterPhase(m, phase);
  const target = musicTargetFor(phase);
  const muteFactor = muted ? 0 : 1;
  for (let i = 0; i < m.tracks.length; i++) {
    const t = m.tracks[i];
    if (t.broken || t.element === null || t.gain === null) continue;
    const desired = t.id === target ? 1 : 0;
    t.level = fadeToward(t.level, desired, dt);
    if (desired > 0 && !t.playing && !t.blocked) {
      t.playing = true;
      requestPlay(t);
    } else if (desired === 0 && t.level === 0 && t.playing) {
      t.playing = false;
      pauseElement(t.element);
    }
    const g = t.level * t.volume * muteFactor;
    if (g !== t.applied) {
      t.gain.gain.value = g;
      t.applied = g;
    }
  }
}

/** Pauses every playing track while the page is hidden and resumes them, in place, when visible. */
export function setMusicPaused(m: MusicState, paused: boolean): void {
  if (m.paused === paused) return;
  m.paused = paused;
  for (let i = 0; i < m.tracks.length; i++) {
    const t = m.tracks[i];
    if (t.broken || t.element === null || !t.playing) continue;
    if (paused) pauseElement(t.element);
    else if (!t.element.ended) requestPlay(t); // a finished sting stays finished
  }
}
