import { beforeEach, describe, expect, it } from 'vitest';
import { RESTART_LOCKOUT, RUN_DURATION } from '../../src/config';
import { consumeAction, pressAction, type InputState } from '../../src/input';
import { createRunState, update, type Phase, type RunState, type UpdateDeps } from '../../src/state';

interface Harness {
  deps: UpdateDeps;
  calls: string[];
  sleighInputs: InputState[];
  lastEventAtCall: Array<RunState['lastEvent']>;
}

function makeHarness(input: InputState = { steer: 0, action: false }): Harness {
  const calls: string[] = [];
  const sleighInputs: InputState[] = [];
  const lastEventAtCall: Array<RunState['lastEvent']> = [];
  const deps = {
    sleigh: { group: { rotation: { z: 0 } }, position: 0, speed: 0, needle: 0, bank: 0, cooldown: 0 },
    track: {},
    hud: {},
    input,
    fns: {
      sleigh: (_dt: number, rs: RunState, inp: InputState) => {
        calls.push('sleigh');
        sleighInputs.push(inp);
        lastEventAtCall.push(rs.lastEvent);
      },
      track: () => {
        calls.push('track');
      },
      hud: () => {
        calls.push('hud');
      },
    },
  } as unknown as UpdateDeps;
  return { deps, calls, sleighInputs, lastEventAtCall };
}

const ORDER = ['sleigh', 'track', 'hud'];

beforeEach(() => {
  consumeAction(); // clear any latched press from a previous test
});

describe('createRunState', () => {
  it('starts in the menu phase (Requirement 9.1)', () => {
    expect(createRunState().phase).toBe('menu');
  });
});

describe('update order', () => {
  it('calls sleigh, track, hud in order every frame while in menu (Requirement 9.9)', () => {
    const h = makeHarness();
    const rs = createRunState();
    for (let i = 0; i < 3; i++) update(1 / 60, rs, h.deps);
    expect(rs.phase).toBe('menu');
    expect(h.calls).toEqual([...ORDER, ...ORDER, ...ORDER]);
  });

  it('calls sleigh, track, hud in order every frame while racing (Requirement 9.9)', () => {
    const h = makeHarness();
    const rs = createRunState();
    rs.phase = 'racing';
    for (let i = 0; i < 4; i++) update(1 / 60, rs, h.deps);
    expect(rs.phase).toBe('racing');
    expect(h.calls).toEqual([...ORDER, ...ORDER, ...ORDER, ...ORDER]);
  });

  it('calls sleigh, track, hud in order every frame while done (Requirement 9.9)', () => {
    const h = makeHarness();
    const rs = createRunState();
    rs.phase = 'done';
    for (let i = 0; i < 3; i++) update(1 / 60, rs, h.deps);
    expect(rs.phase).toBe('done');
    expect(h.calls).toEqual([...ORDER, ...ORDER, ...ORDER]);
  });

  it('keeps the order on frames that change phase (Requirement 9.9)', () => {
    const h = makeHarness();
    const rs = createRunState();
    // menu -> racing
    pressAction();
    update(1 / 60, rs, h.deps);
    expect(rs.phase).toBe('racing');
    // racing -> done
    update(RUN_DURATION + 1, rs, h.deps);
    expect(rs.phase).toBe('done');
    // done -> menu
    const phases: Phase[] = [];
    pressAction();
    update(RESTART_LOCKOUT + 1, rs, h.deps);
    phases.push(rs.phase);
    expect(phases).toEqual(['menu']);
    expect(h.calls).toEqual([...ORDER, ...ORDER, ...ORDER]);
  });
});

describe('lastEvent reset', () => {
  it.each<Phase>(['menu', 'racing', 'done'])('clears lastEvent before the sleigh update in %s', (phase) => {
    const h = makeHarness();
    const rs = createRunState();
    rs.phase = phase;
    rs.lastEvent = 'perfect';
    update(1 / 60, rs, h.deps);
    expect(h.lastEventAtCall).toEqual([null]);
    expect(rs.lastEvent).toBeNull();
  });
});

describe('menu -> racing start frame', () => {
  it('passes action:false to the sleigh update when the latch started the run', () => {
    const h = makeHarness({ steer: 0.5, action: false });
    const rs = createRunState();
    pressAction();
    update(1 / 60, rs, h.deps);
    expect(rs.phase).toBe('racing');
    expect(h.sleighInputs).toHaveLength(1);
    expect(h.sleighInputs[0].action).toBe(false);
    expect(h.sleighInputs[0].steer).toBe(0.5);
  });

  it('passes action:false when the input snapshot carried the press', () => {
    const h = makeHarness({ steer: -1, action: true });
    const rs = createRunState();
    update(1 / 60, rs, h.deps);
    expect(rs.phase).toBe('racing');
    expect(h.sleighInputs[0].action).toBe(false);
    expect(h.sleighInputs[0].steer).toBe(-1);
  });

  it('forwards the real input unchanged on later racing frames', () => {
    const input: InputState = { steer: 0, action: true };
    const h = makeHarness(input);
    const rs = createRunState();
    rs.phase = 'racing';
    update(1 / 60, rs, h.deps);
    expect(h.sleighInputs[0]).toBe(input);
  });
});
