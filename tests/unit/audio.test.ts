import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createAudioState, setMuted, setPageHidden, unlock, update } from '../../src/audio';
import { MUSIC_VOLUME } from '../../src/config';
import type { RunState } from '../../src/state';
import { FakeAudio, FakeCtx } from '../helpers/audio-fakes';

type G = {
  Audio?: unknown;
  AudioContext?: unknown;
};
const g = globalThis as G;
let lastCtx: FakeCtx | null = null;

class TestCtx extends FakeCtx {
  constructor() {
    super();
    lastCtx = this;
  }
}

function rs(phase: RunState['phase'], lastEvent: RunState['lastEvent'] = null): RunState {
  return { phase, lastEvent } as unknown as RunState;
}

function frames(state: ReturnType<typeof createAudioState>, phase: RunState['phase'], seconds: number, lastEvent: RunState['lastEvent'] = null): void {
  for (let i = 0; i < Math.round(seconds / 0.05); i++) update(0.05, rs(phase, i === 0 ? lastEvent : null), state);
}

beforeEach(() => {
  FakeAudio.instances = [];
  FakeAudio.failConstruct = false;
  lastCtx = null;
  g.Audio = FakeAudio;
  g.AudioContext = TestCtx;
});

afterEach(() => {
  delete g.Audio;
  delete g.AudioContext;
});

describe('audio music integration', () => {
  it('creates no audio elements before the first interaction', () => {
    const state = createAudioState();
    frames(state, 'menu', 1);
    expect(FakeAudio.instances).toHaveLength(0);
    expect(state.music).toBeNull();
  });

  it('builds the music once on unlock, even if unlock is called again', () => {
    const state = createAudioState();
    unlock(state);
    unlock(state);
    expect(state.music).not.toBeNull();
    expect(FakeAudio.instances).toHaveLength(3);
  });

  it('plays the menu loop in the menu and the gameplay loop while racing', () => {
    const state = createAudioState();
    unlock(state);
    for (const el of FakeAudio.instances) el.resetCounters();
    frames(state, 'menu', 1);
    expect(FakeAudio.instances[0].playCalls).toBe(1);
    frames(state, 'racing', 1);
    expect(FakeAudio.instances[1].playCalls).toBe(1);
    frames(state, 'done', 0.1);
    expect(FakeAudio.instances[2].playCalls).toBe(1);
  });

  it('silences music while muted and keeps the sound effects quiet, then restores both', () => {
    const state = createAudioState();
    unlock(state);
    frames(state, 'racing', 2);
    const gains = lastCtx?.gains ?? [];
    expect(gains[1].gain.value).toBeCloseTo(MUSIC_VOLUME);
    setMuted(state, true);
    frames(state, 'racing', 0.1, 'perfect');
    for (const gain of gains) expect(gain.gain.value).toBe(0);
    expect(lastCtx?.oscillators).toBe(0);
    setMuted(state, false);
    frames(state, 'racing', 0.1);
    expect(gains[1].gain.value).toBeCloseTo(MUSIC_VOLUME);
  });

  it('still plays the synthesized sound effect for a racing event', () => {
    const state = createAudioState();
    unlock(state);
    frames(state, 'menu', 0.1, 'perfect');
    expect(lastCtx?.oscillators).toBe(0); // sound effects only play while racing
    frames(state, 'racing', 0.05, 'perfect');
    expect(lastCtx?.oscillators).toBe(1);
  });

  it('pauses music while the page is hidden and resumes in place', () => {
    const state = createAudioState();
    unlock(state);
    frames(state, 'racing', 1);
    const gameplay = FakeAudio.instances[1];
    gameplay.currentTime = 12;
    setPageHidden(state, true);
    expect(gameplay.paused).toBe(true);
    setPageHidden(state, false);
    expect(gameplay.paused).toBe(false);
    expect(gameplay.currentTime).toBe(12);
  });

  it('starts paused when the music is created while the page is hidden', () => {
    const state = createAudioState();
    setPageHidden(state, true);
    unlock(state);
    for (const el of FakeAudio.instances) el.resetCounters(); // drop the priming calls
    frames(state, 'menu', 1);
    expect(FakeAudio.instances[0].playCalls).toBe(0);
    setPageHidden(state, false);
    frames(state, 'menu', 0.1);
    expect(FakeAudio.instances[0].playCalls).toBe(1);
  });
});

describe('audio failure handling', () => {
  it('stays silent without throwing when AudioContext is unavailable', () => {
    delete g.AudioContext;
    const state = createAudioState();
    expect(() => unlock(state)).not.toThrow();
    expect(() => frames(state, 'racing', 1, 'perfect')).not.toThrow();
    expect(state.music).toBeNull();
    expect(FakeAudio.instances).toHaveLength(0);
  });

  it('keeps the game running when the Audio element cannot be constructed', () => {
    FakeAudio.failConstruct = true;
    const state = createAudioState();
    expect(() => unlock(state)).not.toThrow();
    expect(() => frames(state, 'racing', 1, 'perfect')).not.toThrow();
    expect(lastCtx?.oscillators).toBeGreaterThan(0); // sound effects still work
  });

  it('keeps the sound effects working when the music graph cannot be built', () => {
    class BadCtx extends TestCtx {
      failCreateGain = true;
    }
    g.AudioContext = BadCtx;
    const state = createAudioState();
    expect(() => unlock(state)).not.toThrow();
    expect(() => frames(state, 'racing', 0.1)).not.toThrow();
  });
});
