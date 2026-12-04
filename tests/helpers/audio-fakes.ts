// Fake Audio element and AudioContext for tests. The vitest environment is plain node, so there is
// no real audio. These record calls so tests can assert what the music and sound code did.
import type { MusicContext, MusicDeps, MusicState } from '../../src/music';
import { createMusic, updateMusic } from '../../src/music';
import type { Phase } from '../../src/state';

export class FakeAudio {
  static instances: FakeAudio[] = [];
  static failConstruct = false;
  loop = false;
  preload = '';
  currentTime = 0;
  ended = false;
  paused = true;
  playCalls = 0;
  pauseCalls = 0;
  playImpl: () => Promise<void> | undefined = () => Promise.resolve();
  private listeners = new Map<string, Array<() => void>>();

  constructor(public url: string = '') {
    if (FakeAudio.failConstruct) throw new Error('Audio unavailable');
    FakeAudio.instances.push(this);
  }
  play(): Promise<void> | undefined {
    this.playCalls++;
    this.paused = false;
    return this.playImpl();
  }
  pause(): void {
    this.pauseCalls++;
    this.paused = true;
  }
  addEventListener(type: string, fn: () => void): void {
    const list = this.listeners.get(type) ?? [];
    list.push(fn);
    this.listeners.set(type, list);
  }
  emit(type: string): void {
    for (const fn of this.listeners.get(type) ?? []) fn();
  }
  resetCounters(): void {
    this.playCalls = 0;
    this.pauseCalls = 0;
  }
}

export interface FakeGain {
  gain: {
    value: number;
    setValueAtTime(): void;
    exponentialRampToValueAtTime(): void;
  };
  writes: number[];
  connect(): void;
}

export function fakeGain(): FakeGain {
  const writes: number[] = [];
  let v = 0;
  const gain = {
    get value(): number {
      return v;
    },
    set value(x: number) {
      v = x;
      writes.push(x);
    },
    setValueAtTime(): void {},
    exponentialRampToValueAtTime(): void {},
  };
  return { gain, writes, connect(): void {} };
}

export class FakeCtx {
  state = 'running';
  currentTime = 0;
  destination = {};
  gains: FakeGain[] = [];
  oscillators = 0;
  failCreateGain = false;
  resume(): Promise<void> {
    return Promise.resolve();
  }
  createGain(): FakeGain {
    if (this.failCreateGain) throw new Error('no gain');
    const g = fakeGain();
    this.gains.push(g);
    return g;
  }
  createMediaElementSource(): { connect(): void } {
    return { connect(): void {} };
  }
  createOscillator(): object {
    this.oscillators++;
    return { type: '', frequency: { setValueAtTime(): void {} }, connect(): void {}, start(): void {}, stop(): void {} };
  }
}

export interface MusicRig {
  music: MusicState;
  ctx: FakeCtx;
  /** In track order: menu, gameplay, sting. */
  elements: FakeAudio[];
  gains: FakeGain[];
}

/** Builds a music state on fakes. Priming calls made during creation are cleared. */
export function makeMusicRig(prepare?: (el: FakeAudio, index: number) => void): MusicRig {
  const ctx = new FakeCtx();
  const elements: FakeAudio[] = [];
  const deps: MusicDeps = {
    createElement: (url) => {
      const el = new FakeAudio(url);
      prepare?.(el, elements.length);
      elements.push(el);
      return el as unknown as HTMLAudioElement;
    },
    resolveUrl: (p) => p,
  };
  const music = createMusic(ctx as unknown as MusicContext, deps);
  for (const el of elements) el.resetCounters();
  return { music, ctx, elements, gains: ctx.gains };
}

/** Runs updateMusic for `seconds` of game time in fixed steps. */
export function runMusic(rig: MusicRig, phase: Phase, seconds: number, muted = false, dt = 0.05): void {
  const steps = Math.max(1, Math.round(seconds / dt));
  for (let i = 0; i < steps; i++) updateMusic(dt, phase, rig.music, muted);
}
