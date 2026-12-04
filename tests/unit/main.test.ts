// Unit tests for scene setup limits (Req 10.5) and per-frame allocation (Req 10.6).
//
// Limits of the allocation check:
// - `three` is mocked so every THREE class (Vector3, Color, Matrix4, Box3, ...) is a Proxy that
//   counts `new` calls made by src modules. We assert the count does not change across measured frames.
// - Plain object/array literals and non-THREE constructors cannot be intercepted. For those we assert
//   identity instead: the handles passed in (RunState, SleighObject, TrackState, HudHandle, camera pose)
//   keep the same reference, the same own-property keys, and the same array references/lengths.
// - The first frames are a warm-up (lazy init, first recycle); only later frames are measured.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const counter = vi.hoisted(() => ({ news: 0 }));

vi.mock('three', async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  const wrapped: Record<string, unknown> = { ...actual };
  for (const [name, value] of Object.entries(actual)) {
    if (typeof value === 'function' && /^[A-Z]/.test(name) && value.prototype) {
      wrapped[name] = new Proxy(value, {
        construct(target, args, newTarget) {
          counter.news++;
          return Reflect.construct(target, args, newTarget);
        },
      });
    }
  }
  return wrapped;
});

import * as THREE from 'three';
import { SHADOW_MAP_SIZE } from '../../src/config';
import { createHud } from '../../src/hud';
import { getInput } from '../../src/input';
import {
  cameraPoseForPhase,
  chaseCameraTarget,
  createCameraPose,
  fovForSpeed,
  menuCameraPose,
  setupLights,
} from '../../src/main';
import { createSleighState, update as sleighUpdate } from '../../src/sleigh';
import { createRunState, update as stateUpdate } from '../../src/state';
import { createTrack, update as trackUpdate } from '../../src/track';
import { update as hudUpdate } from '../../src/hud';

class FakeEl {
  classes = new Set<string>();
  children: FakeEl[] = [];
  listeners: Record<string, ((e: Event) => void)[]> = {};
  ownerDocument: { createElement: () => FakeEl } | undefined;
  textContent = '';
  style: Record<string, string> = {};
  classList = { add: (c: string) => void this.classes.add(c) };
  appendChild(c: FakeEl): FakeEl {
    this.children.push(c);
    return c;
  }
  addEventListener(type: string, fn: (e: Event) => void): void {
    (this.listeners[type] ??= []).push(fn);
  }
}

function makeHud() {
  const root = new FakeEl();
  root.ownerDocument = { createElement: () => new FakeEl() };
  return createHud(root as unknown as HTMLElement, () => {});
}

const WARMUP = 120;
const MEASURED = 600;
const DT = 1 / 60;

/** Own-property signature: keys plus array lengths/references, to catch new array properties. */
function shape(obj: object): string {
  return Object.keys(obj)
    .map((k) => `${k}:${Array.isArray((obj as Record<string, unknown>)[k]) ? ((obj as Record<string, unknown[]>)[k]).length : ''}`)
    .join(',');
}

beforeEach(() => {
  counter.news = 0;
});

describe('scene setup (Requirement 10.5)', () => {
  it('adds at most one directional light, with no shadow map above SHADOW_MAP_SIZE', () => {
    const scene = new THREE.Scene();
    const { sun } = setupLights(scene);
    const directional: THREE.Light[] = [];
    scene.traverse((o) => {
      if ((o as THREE.DirectionalLight).isDirectionalLight) directional.push(o as THREE.Light);
    });
    expect(directional.length).toBeLessThanOrEqual(1);
    expect(directional).toContain(sun);
    const lightsWithShadows = scene.children.filter((o) => (o as THREE.Light).isLight && (o as THREE.Light).castShadow);
    for (const l of lightsWithShadows) {
      const size = (l as THREE.DirectionalLight).shadow.mapSize;
      expect(size.x).toBeLessThanOrEqual(SHADOW_MAP_SIZE);
      expect(size.y).toBeLessThanOrEqual(SHADOW_MAP_SIZE);
    }
    expect(sun.shadow.mapSize.x).toBeLessThanOrEqual(SHADOW_MAP_SIZE);
  });
});

describe('no per-frame allocation after the first frame (Requirement 10.6)', () => {
  it('counting proxy detects THREE constructions (sanity)', () => {
    const before = counter.news;
    new THREE.Vector3();
    expect(counter.news).toBe(before + 1);
  });

  it('sleigh.update, track.update and hud.update construct nothing and keep handle identity', () => {
    const scene = new THREE.Scene();
    const track = createTrack(scene);
    const sleigh = createSleighState(new THREE.Group());
    const hud = makeHud();
    const rs = createRunState();
    rs.phase = 'racing';
    rs.timeRemaining = 1e9;

    const refs = { rs, track, sleigh, hud, segs: track.segments, nodes: hud.nodes };
    const shapes = [shape(rs), shape(track), shape(sleigh), shape(hud)];
    const input = { steer: 0.7, action: false };

    const frame = (i: number): void => {
      input.action = i % 45 === 0;
      sleighUpdate(DT, rs, input, sleigh);
      trackUpdate(DT, rs, track);
      hudUpdate(DT, rs, hud);
    };
    for (let i = 0; i < WARMUP; i++) frame(i);

    const before = counter.news;
    for (let i = 0; i < MEASURED; i++) frame(i);
    expect(counter.news).toBe(before);

    expect(refs.track.segments).toBe(refs.segs);
    expect(refs.hud.nodes).toBe(refs.nodes);
    expect([shape(rs), shape(track), shape(sleigh), shape(hud)]).toEqual(shapes);
    expect(track.segments.length).toBe(refs.segs.length);
  });

  it('state.update on racing frames constructs nothing and keeps all handles', () => {
    const scene = new THREE.Scene();
    const track = createTrack(scene);
    const sleigh = createSleighState(new THREE.Group());
    const hud = makeHud();
    const rs = createRunState();
    rs.phase = 'racing';
    rs.timeRemaining = 1e9;
    const input = { steer: -0.4, action: false };
    const deps = { sleigh, track, hud, input };
    const shapes = [shape(rs), shape(deps), shape(track), shape(sleigh)];

    for (let i = 0; i < WARMUP; i++) stateUpdate(DT, rs, deps);
    const before = counter.news;
    for (let i = 0; i < MEASURED; i++) {
      deps.input.action = i % 50 === 0;
      stateUpdate(DT, rs, deps);
    }
    expect(counter.news).toBe(before);
    expect(rs.phase).toBe('racing');
    expect(deps.sleigh).toBe(sleigh);
    expect(deps.track).toBe(track);
    expect(deps.hud).toBe(hud);
    expect([shape(rs), shape(deps), shape(track), shape(sleigh)]).toEqual(shapes);
  });

  it('camera pose helpers construct nothing and return the same out object', () => {
    const out = createCameraPose();
    const before = counter.news;
    let camX = 0;
    for (let i = 0; i < MEASURED; i++) {
      const phase = i % 3 === 0 ? 'menu' : 'racing';
      const r = cameraPoseForPhase(phase, Math.sin(i), camX, DT, out);
      expect(r).toBe(out);
      camX = out.x;
      expect(chaseCameraTarget(1, 0, camX, DT, out)).toBe(out);
      expect(menuCameraPose(out)).toBe(out);
      fovForSpeed(i);
    }
    expect(counter.news).toBe(before);
    expect(Object.keys(out)).toEqual(Object.keys(createCameraPose()));
  });

  it('getInput returns a stable reference between frames', () => {
    expect(getInput()).toBe(getInput());
  });
});

import { worldX as _worldX } from '../../src/main';
import { it as _it, expect as _expect } from 'vitest';
_it('worldX mirrors steer-space offset so +steer is screen-right', () => {
  _expect(_worldX(3)).toBe(-3);
  _expect(_worldX(-3)).toBe(3);
  _expect(_worldX(0)).toBe(0);
});
