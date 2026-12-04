import { afterEach, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { loadPropTextures, makeSprite, propMaterial, setPropTextureLoader } from '../../src/props';
import { createPickups, update } from '../../src/pickups';
import { createRunState } from '../../src/state';

type Load = (url: string, ok: (t: THREE.Texture) => void, p: undefined, err?: (e: unknown) => void) => void;

function fakeLoader(behavior: 'pending' | 'ok' | 'fail') {
  const calls: string[] = [];
  const pending: Array<() => void> = [];
  const load: Load = (url, ok, _p, err) => {
    calls.push(url);
    const finish = (): void => {
      if (behavior === 'fail') err?.(new Error('missing'));
      else ok(Object.assign(new THREE.Texture(), { image: { width: 200, height: 100 } }));
    };
    if (behavior === 'pending') pending.push(finish);
    else finish();
  };
  return { loader: { load }, calls, pending };
}

afterEach(() => setPropTextureLoader(null));

describe('makeSprite', () => {
  it('keeps the fallback visible and the sprite hidden while the texture is loading', () => {
    setPropTextureLoader(fakeLoader('pending').loader);
    const fallback = new THREE.Group();
    const marker = makeSprite('bell', 2, fallback);
    const sprite = marker.children.find((c) => c instanceof THREE.Sprite) as THREE.Sprite;
    expect(fallback.visible).toBe(true);
    expect(sprite.visible).toBe(false);
  });

  it('keeps the fallback when loading fails', () => {
    setPropTextureLoader(fakeLoader('fail').loader);
    const fallback = new THREE.Group();
    const marker = makeSprite('drone', 2, fallback);
    const sprite = marker.children.find((c) => c instanceof THREE.Sprite) as THREE.Sprite;
    expect(fallback.visible).toBe(true);
    expect(sprite.visible).toBe(false);
  });

  it('swaps to the sprite when the texture arrives, using the image aspect for width', () => {
    const f = fakeLoader('pending');
    setPropTextureLoader(f.loader);
    const fallback = new THREE.Group();
    const marker = makeSprite('chimney', 4, fallback, true);
    f.pending.forEach((fn) => fn());
    const sprite = marker.children.find((c) => c instanceof THREE.Sprite) as THREE.Sprite;
    expect(fallback.visible).toBe(false);
    expect(sprite.visible).toBe(true);
    expect(sprite.scale.x).toBeCloseTo(8);
    expect(sprite.scale.y).toBeCloseTo(4);
    expect(sprite.center.y).toBe(0);
  });

  it('shows the sprite immediately when the texture is already cached', () => {
    setPropTextureLoader(fakeLoader('ok').loader);
    loadPropTextures();
    const fallback = new THREE.Group();
    const marker = makeSprite('bell', 1, fallback);
    const sprite = marker.children.find((c) => c instanceof THREE.Sprite) as THREE.Sprite;
    expect(sprite.visible).toBe(true);
    expect(fallback.visible).toBe(false);
  });

  it('shares one material per kind and loads each file once', () => {
    const f = fakeLoader('ok');
    setPropTextureLoader(f.loader);
    loadPropTextures();
    loadPropTextures();
    expect(propMaterial('bell')).toBe(propMaterial('bell'));
    expect(propMaterial('bell')).not.toBe(propMaterial('drone'));
    expect(f.calls.length).toBe(4);
  });
});

describe('sprite pickups', () => {
  it('hides a sprite pickup marker when it is collected', () => {
    setPropTextureLoader(fakeLoader('ok').loader);
    const scene = new THREE.Scene();
    const state = createPickups(scene);
    const pk = state.pickups[0];
    const run = createRunState();
    run.phase = 'racing';
    run.distanceTraveled = pk.trackDistance;
    run.laneOffset = pk.lane;
    update(0.016, run, state);
    expect(pk.collected).toBe(true);
    expect(pk.marker.visible).toBe(false);
  });
});
