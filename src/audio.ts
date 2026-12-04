// Tiny WebAudio sound effects. Every sound effect is synthesized with an oscillator
// and a gain envelope; no effect files are loaded. Recorded music lives in music.ts
// and is created and driven from here. No DOM is touched except through music.ts.
// No AudioContext exists until `unlock` is called on the first user
// interaction. Any WebAudio failure leaves `ctx` null and sound stays off.
import { AUDIO_EVENTS, AUDIO_MAX_SOUND_DURATION, AUDIO_VOLUME } from './config';
import { createMusic, setMusicPaused, updateMusic, type MusicState } from './music';
import type { RunState } from './state';

export type SoundParams = (typeof AUDIO_EVENTS)[keyof typeof AUDIO_EVENTS];

export interface AudioState {
  ctx: AudioContext | null;
  muted: boolean;
  /** True once First_Interaction has occurred. */
  unlocked: boolean;
  /** Recorded music, created on First_Interaction. Null until then or if it could not be built. */
  music: MusicState | null;
  /** Latest page visibility, kept so music created after a hide starts paused. */
  hidden: boolean;
}

type AudioContextCtor = new () => AudioContext;

function getAudioContextCtor(): AudioContextCtor | null {
  const g = globalThis as { AudioContext?: AudioContextCtor; webkitAudioContext?: AudioContextCtor };
  return g.AudioContext ?? g.webkitAudioContext ?? null;
}

export function createAudioState(): AudioState {
  return { ctx: null, muted: false, unlocked: false, music: null, hidden: false };
}

/** Call on the first keyboard/pointer event. Creates or resumes the context and builds the music. */
export function unlock(state: AudioState): void {
  state.unlocked = true;
  try {
    if (state.ctx === null) {
      const Ctor = getAudioContextCtor();
      if (Ctor === null) return;
      state.ctx = new Ctor();
    }
    if (state.ctx.state === 'suspended') {
      state.ctx.resume().catch(() => {
        state.ctx = null;
      });
    }
  } catch {
    state.ctx = null;
  }
  if (state.ctx !== null && state.music === null) {
    try {
      state.music = createMusic(state.ctx);
      if (state.hidden) setMusicPaused(state.music, true);
    } catch {
      state.music = null;
    }
  }
}

export function setMuted(state: AudioState, muted: boolean): void {
  state.muted = muted;
}

/** Page visibility from main.ts: hidden pauses the music, visible resumes it in place. */
export function setPageHidden(state: AudioState, hidden: boolean): void {
  state.hidden = hidden;
  if (state.music !== null) setMusicPaused(state.music, hidden);
}

/** Resolves an event to its Config sound parameters, or null for no sound. */
export function soundParamsFor(event: RunState['lastEvent']): SoundParams | null {
  if (event === null) return null;
  return Object.prototype.hasOwnProperty.call(AUDIO_EVENTS, event) ? AUDIO_EVENTS[event] : null;
}

/** Extra notes after the base delivery tone: a rising major arpeggio (offset seconds, frequency Hz). */
const DELIVERY_CHIME: readonly (readonly [number, number])[] = [[0.08, 880], [0.16, 1320], [0.24, 1760]];

function play(ctx: AudioContext, params: SoundParams, delay = 0, frequency: number = params.frequency): void {
  const duration = Math.min(params.duration, AUDIO_MAX_SOUND_DURATION);
  const now = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = params.type;
  osc.frequency.setValueAtTime(frequency, now);
  gain.gain.setValueAtTime(AUDIO_VOLUME, now);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration);
}

/** Plays at most one sound effect for this frame's `lastEvent`, and drives the music. */
export function update(dt: number, runState: RunState, state: AudioState): void {
  if (!state.unlocked || state.ctx === null) return;
  // Music runs in every phase and while muted (mute only zeroes its gain).
  if (state.music !== null) updateMusic(dt, runState.phase, state.music, state.muted);
  if (state.muted) return;
  if (runState.phase !== 'racing') return;
  const params = soundParamsFor(runState.lastEvent);
  if (params === null) return;
  try {
    play(state.ctx, params);
    if (runState.lastEvent === 'delivery') {
      for (const [delay, frequency] of DELIVERY_CHIME) play(state.ctx, params, delay, frequency);
    }
  } catch {
    state.ctx = null;
  }
}
