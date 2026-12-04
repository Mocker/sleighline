// Billboard sprite props. Textures load asynchronously and are cached per kind. Each marker is a Group holding
// the primitive fallback (visible) and a Sprite (hidden); when the texture is ready the sprite replaces the
// fallback. If loading fails the fallback simply stays, so the game never depends on the PNGs.
import * as THREE from 'three';
import { assetUrl } from './sleigh';

export type PropKind = 'bell' | 'candycane' | 'chimney' | 'drone';

export const PROP_FILES: Record<PropKind, string> = {
  bell: 'assets/props/bell.png',
  candycane: 'assets/props/candycane.png',
  chimney: 'assets/props/chimney.png',
  drone: 'assets/props/drone.png',
};

interface TextureLoaderLike {
  load(
    url: string,
    onLoad: (texture: THREE.Texture) => void,
    onProgress?: undefined,
    onError?: (err: unknown) => void,
  ): unknown;
}

interface PropEntry {
  material: THREE.SpriteMaterial;
  status: 'loading' | 'ready' | 'failed';
  aspect: number; // width / height of the source image
  listeners: Array<() => void>;
}

const cache = new Map<PropKind, PropEntry>();
let loader: TextureLoaderLike | null = null;

/** Test hook: replace the texture loader and clear the cache. Pass null to restore the default. */
export function setPropTextureLoader(l: TextureLoaderLike | null): void {
  loader = l;
  cache.clear();
}

function getEntry(kind: PropKind): PropEntry {
  const existing = cache.get(kind);
  if (existing) return existing;

  const entry: PropEntry = {
    material: new THREE.SpriteMaterial({ transparent: true, depthWrite: false, fog: true }),
    status: 'loading',
    aspect: 1,
    listeners: [],
  };
  cache.set(kind, entry);

  const l = loader ?? (loader = new THREE.TextureLoader());
  l.load(
    assetUrl(PROP_FILES[kind]),
    (texture) => {
      texture.colorSpace = THREE.SRGBColorSpace;
      const img = texture.image as { width?: number; height?: number } | undefined;
      if (img && img.width && img.height) entry.aspect = img.width / img.height;
      entry.material.map = texture;
      entry.material.needsUpdate = true;
      entry.status = 'ready';
      const pending = entry.listeners;
      entry.listeners = [];
      for (const fn of pending) fn();
    },
    undefined,
    () => {
      entry.status = 'failed';
      entry.listeners = [];
    },
  );
  return entry;
}

/** Starts loading every prop texture. Safe to call more than once. */
export function loadPropTextures(): void {
  for (const kind of Object.keys(PROP_FILES) as PropKind[]) getEntry(kind);
}

/** The shared material for a kind (same instance on every call). */
export function propMaterial(kind: PropKind): THREE.SpriteMaterial {
  return getEntry(kind).material;
}

/**
 * Builds a marker: `fallback` stays visible until the sprite texture is ready, then the sprite (world height
 * `height`, width from the image aspect) replaces it. `anchorBottom` pivots the sprite at its bottom edge.
 */
export function makeSprite(
  kind: PropKind,
  height: number,
  fallback: THREE.Object3D,
  anchorBottom = false,
): THREE.Group {
  const entry = getEntry(kind);
  const group = new THREE.Group();
  group.add(fallback);

  const sprite = new THREE.Sprite(entry.material);
  sprite.visible = false;
  sprite.center.set(0.5, anchorBottom ? 0 : 0.5);
  group.add(sprite);

  const show = (): void => {
    sprite.scale.set(height * entry.aspect, height, 1);
    sprite.visible = true;
    fallback.visible = false;
  };
  if (entry.status === 'ready') show();
  else if (entry.status === 'loading') entry.listeners.push(show);
  return group;
}
