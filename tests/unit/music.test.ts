import { describe, it, expect } from 'vitest';
import { MUSIC_FADE_SECONDS, MUSIC_TRACKS, MUSIC_VOLUME, STING_VOLUME } from '../../src/config';
import { fadeToward, musicTargetFor, setMusicPaused, updateMusic } from '../../src/music';
import type { Phase } from '../../src/state';
import { makeMusicRig, runMusic } from '../helpers/audio-fakes';

const MENU = 0;
const GAMEPLAY = 1;
const STING = 2;

describe('musicTargetFor', () => {
  it('maps each phase to its track and unknown phases to null', () => {
    expect(musicTargetFor('menu')).toBe('menu');
    expect(musicTargetFor('racing')).toBe('gameplay');
    expect(musicTargetFor('done')).toBe('sting');
    expect(musicTargetFor('bogus' as Phase)).toBeNull();
  });
});

describe('fadeToward', () => {
  it('steps by dt over the fade time and never overshoots', () => {
    expect(fadeToward(0, 1, MUSIC_FADE_SECONDS / 4)).toBeCloseTo(0.25);
    expect(fadeToward(0.9, 1, MUSIC_FADE_SECONDS)).toBe(1);
    expect(fadeToward(0.1, 0, MUSIC_FADE_SECONDS)).toBe(0);
    expect(fadeToward(0.5, 0.5, 1)).toBe(0.5);
  });
  it('ignores bad frame times and sanitizes bad levels', () => {
    for (const dt of [0, -1, NaN, Infinity, -Infinity]) expect(fadeToward(0.4, 1, dt)).toBe(0.4);
    expect(fadeToward(NaN, 1, 0)).toBe(0);
    expect(fadeToward(5, 1, 0)).toBe(1);
    expect(fadeToward(0.5, NaN, 1)).toBe(0);
  });
});

describe('createMusic', () => {
  it('builds three silent tracks: two loops and a one-shot sting', () => {
    const rig = makeMusicRig();
    expect(rig.elements.map((e) => e.url)).toEqual([MUSIC_TRACKS.menu, MUSIC_TRACKS.gameplay, MUSIC_TRACKS.sting]);
    expect(rig.elements.map((e) => e.loop)).toEqual([true, true, false]);
    expect(rig.gains.map((g) => g.gain.value)).toEqual([0, 0, 0]);
  });
  it('primes every element with play then pause inside the gesture', () => {
    let primed = 0;
    makeMusicRig((el) => {
      const play = el.play.bind(el);
      el.play = () => {
        primed++;
        return play();
      };
    });
    expect(primed).toBe(3);
  });
});

describe('phase playback', () => {
  it('plays only the menu loop in the menu, fading in to MUSIC_VOLUME', () => {
    const rig = makeMusicRig();
    runMusic(rig, 'menu', MUSIC_FADE_SECONDS + 0.5);
    expect(rig.elements[MENU].playCalls).toBe(1);
    expect(rig.elements[GAMEPLAY].playCalls).toBe(0);
    expect(rig.elements[STING].playCalls).toBe(0);
    expect(rig.gains[MENU].gain.value).toBeCloseTo(MUSIC_VOLUME);
  });

  it('crossfades from menu to gameplay and restarts the gameplay loop', () => {
    const rig = makeMusicRig();
    runMusic(rig, 'menu', 2);
    rig.elements[GAMEPLAY].currentTime = 42;
    runMusic(rig, 'racing', 0.5);
    expect(rig.elements[GAMEPLAY].currentTime).toBe(0);
    expect(rig.elements[GAMEPLAY].playCalls).toBe(1);
    expect(rig.gains[MENU].gain.value).toBeGreaterThan(0);
    expect(rig.gains[MENU].gain.value).toBeLessThan(MUSIC_VOLUME);
    runMusic(rig, 'racing', MUSIC_FADE_SECONDS + 0.5);
    expect(rig.gains[MENU].gain.value).toBe(0);
    expect(rig.elements[MENU].paused).toBe(true);
    expect(rig.gains[GAMEPLAY].gain.value).toBeCloseTo(MUSIC_VOLUME);
  });

  it('fades gameplay out and plays the sting once, at full level, when the run ends', () => {
    const rig = makeMusicRig();
    runMusic(rig, 'racing', 3);
    runMusic(rig, 'done', 0.05);
    expect(rig.elements[STING].playCalls).toBe(1);
    expect(rig.elements[STING].currentTime).toBe(0);
    expect(rig.gains[STING].gain.value).toBeCloseTo(STING_VOLUME);
    expect(rig.gains[GAMEPLAY].gain.value).toBeGreaterThan(0);
    runMusic(rig, 'done', MUSIC_FADE_SECONDS + 0.5);
    expect(rig.gains[GAMEPLAY].gain.value).toBe(0);
    expect(rig.elements[GAMEPLAY].paused).toBe(true);
    expect(rig.elements[STING].playCalls).toBe(1); // not replayed while staying in done
  });

  it('plays the sting again and restarts gameplay on the next run', () => {
    const rig = makeMusicRig();
    runMusic(rig, 'racing', 2);
    runMusic(rig, 'done', 2);
    runMusic(rig, 'menu', 2);
    expect(rig.elements[MENU].playCalls).toBe(1);
    rig.elements[GAMEPLAY].currentTime = 99;
    runMusic(rig, 'racing', 2);
    expect(rig.elements[GAMEPLAY].currentTime).toBeLessThan(5);
    runMusic(rig, 'done', 0.5);
    expect(rig.elements[STING].playCalls).toBe(2);
  });

  it('fades the menu loop back in when returning to the menu', () => {
    const rig = makeMusicRig();
    runMusic(rig, 'menu', 2);
    runMusic(rig, 'racing', 2);
    runMusic(rig, 'done', 2);
    runMusic(rig, 'menu', 0.5);
    expect(rig.elements[MENU].playCalls).toBe(2);
    expect(rig.gains[MENU].gain.value).toBeGreaterThan(0);
    runMusic(rig, 'menu', 2);
    expect(rig.gains[MENU].gain.value).toBeCloseTo(MUSIC_VOLUME);
  });
});

describe('mute', () => {
  it('writes zero gain while muted and restores the fade level afterwards', () => {
    const rig = makeMusicRig();
    runMusic(rig, 'racing', 2);
    expect(rig.gains[GAMEPLAY].gain.value).toBeCloseTo(MUSIC_VOLUME);
    runMusic(rig, 'racing', 0.1, true);
    for (const g of rig.gains) expect(g.gain.value).toBe(0);
    expect(rig.elements[GAMEPLAY].paused).toBe(false); // keeps its place while muted
    runMusic(rig, 'racing', 0.1, false);
    expect(rig.gains[GAMEPLAY].gain.value).toBeCloseTo(MUSIC_VOLUME);
  });
});

describe('page visibility', () => {
  it('pauses on hide, resumes in place on show, and does nothing while hidden', () => {
    const rig = makeMusicRig();
    runMusic(rig, 'racing', 2);
    rig.elements[GAMEPLAY].currentTime = 17;
    setMusicPaused(rig.music, true);
    expect(rig.elements[GAMEPLAY].paused).toBe(true);
    const before = rig.gains[GAMEPLAY].gain.value;
    runMusic(rig, 'done', 2); // phase change while hidden is not processed
    expect(rig.elements[STING].playCalls).toBe(0);
    expect(rig.gains[GAMEPLAY].gain.value).toBe(before);
    setMusicPaused(rig.music, false);
    expect(rig.elements[GAMEPLAY].paused).toBe(false);
    expect(rig.elements[GAMEPLAY].currentTime).toBe(17);
    updateMusic(0.05, 'done', rig.music, false);
    expect(rig.elements[STING].playCalls).toBe(1);
  });

  it('does not restart a sting that already finished', () => {
    const rig = makeMusicRig();
    runMusic(rig, 'done', 0.5);
    rig.elements[STING].ended = true;
    rig.elements[STING].paused = true;
    rig.elements[STING].resetCounters();
    setMusicPaused(rig.music, true);
    setMusicPaused(rig.music, false);
    expect(rig.elements[STING].playCalls).toBe(0);
  });
});

describe('failure handling', () => {
  it('does not retry a rejected play() every frame, and retries after a phase change', async () => {
    const rig = makeMusicRig((el) => {
      el.playImpl = () => Promise.reject(Object.assign(new Error('blocked'), { name: 'NotAllowedError' }));
    });
    runMusic(rig, 'menu', 0.05);
    await Promise.resolve();
    await Promise.resolve();
    runMusic(rig, 'menu', 1);
    expect(rig.elements[MENU].playCalls).toBe(1);
    runMusic(rig, 'racing', 0.05);
    expect(rig.elements[GAMEPLAY].playCalls).toBe(1);
    runMusic(rig, 'menu', 0.05);
    expect(rig.elements[MENU].playCalls).toBe(2);
  });

  it('treats an AbortError as an interruption, not a failure', async () => {
    const rig = makeMusicRig((el) => {
      el.playImpl = () => Promise.reject(Object.assign(new Error('interrupted'), { name: 'AbortError' }));
    });
    runMusic(rig, 'menu', 0.05);
    await Promise.resolve();
    await Promise.resolve();
    expect(rig.music.byId.menu.blocked).toBe(false);
    expect(rig.music.byId.menu.playing).toBe(true);
  });

  it('survives a synchronous play() throw', () => {
    const rig = makeMusicRig((el) => {
      el.playImpl = () => {
        throw new Error('boom');
      };
    });
    expect(() => runMusic(rig, 'menu', 1)).not.toThrow();
    expect(rig.elements[MENU].playCalls).toBe(1);
  });

  it('leaves a track silent forever after a load error', () => {
    const rig = makeMusicRig();
    rig.elements[GAMEPLAY].emit('error');
    expect(() => runMusic(rig, 'racing', 2)).not.toThrow();
    expect(rig.elements[GAMEPLAY].playCalls).toBe(0);
    expect(rig.gains[GAMEPLAY].gain.value).toBe(0);
  });

  it('marks tracks broken when elements cannot be built', () => {
    const rig = makeMusicRig(() => {
      throw new Error('no element');
    });
    expect(rig.music.tracks.every((t) => t.broken)).toBe(true);
    expect(() => runMusic(rig, 'racing', 1)).not.toThrow();
  });
});

describe('per-frame work', () => {
  it('writes a gain only when its value changes', () => {
    const rig = makeMusicRig();
    runMusic(rig, 'racing', 3);
    const writes = rig.gains[GAMEPLAY].writes.length;
    runMusic(rig, 'racing', 3);
    expect(rig.gains[GAMEPLAY].writes.length).toBe(writes);
  });
});
