// Feature: sleighline-core-game-loop, Property 38: Asset URLs resolve relative to the configured base path
import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { assetUrl } from '../../src/sleigh';

const segment = fc.stringMatching(/^[a-z0-9_-]{1,8}$/);
const base = fc.oneof(
  fc.constantFrom('/', './', '/repo/', '/repo'),
  fc.array(segment, { minLength: 1, maxLength: 3 }).chain((segs) =>
    fc.tuple(fc.constantFrom('/', './'), fc.boolean()).map(([prefix, trailing]) => prefix + segs.join('/') + (trailing ? '/' : '')),
  ),
);
const assetPath = fc
  .tuple(fc.array(segment, { minLength: 0, maxLength: 2 }), segment, fc.constantFrom('glb', 'png', 'json'))
  .map(([dirs, name, ext]) => [...dirs, `${name}.${ext}`].join('/'));

describe('Property 38: Asset URLs resolve relative to the configured base path', () => {
  /**
   * **Validates: Requirements 12.2**
   */
  it('starts with the base, ends with the path, and has no double slashes', () => {
    fc.assert(
      fc.property(base, assetPath, fc.boolean(), (b, path, leadingSlash) => {
        const url = assetUrl(leadingSlash ? '/' + path : path, b);
        const normBase = b.endsWith('/') ? b : b + '/';
        expect(url.startsWith(normBase)).toBe(true);
        expect(url.endsWith(path)).toBe(true);
        expect(url).toBe(normBase + path);
        expect(url.includes('//')).toBe(false);
      }),
      { numRuns: 100 },
    );
  });

  it('defaults to the configured BASE_URL when no base is passed', () => {
    expect(assetUrl('assets/sleigh.glb')).toBe(assetUrl('assets/sleigh.glb', import.meta.env.BASE_URL ?? '/'));
  });
});
