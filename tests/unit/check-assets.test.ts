import { describe, it, expect } from 'vitest';
import { AUDIO_FILES, MAX_AUDIO_BYTES, checkAudioAssets, checkGlbTextures, imageDimensions } from '../../scripts/check-assets.mjs';

// @types/node is not installed; the tests run under Node, so declare Buffer loosely.
/* eslint-disable @typescript-eslint/no-explicit-any */
declare const Buffer: any;
type Buffer = any;

function png(w: number, h: number): Buffer {
  const b = Buffer.alloc(33);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(b, 0);
  b.writeUInt32BE(13, 8);
  b.write('IHDR', 12, 'ascii');
  b.writeUInt32BE(w, 16);
  b.writeUInt32BE(h, 20);
  return b;
}

function jpeg(w: number, h: number): Buffer {
  const b = Buffer.alloc(20);
  b[0] = 0xff; b[1] = 0xd8; b[2] = 0xff; b[3] = 0xc0;
  b.writeUInt16BE(11, 4);
  b[6] = 8;
  b.writeUInt16BE(h, 7);
  b.writeUInt16BE(w, 9);
  return b;
}

function pad4(b: Buffer, fill: number): Buffer {
  const n = (4 - (b.length % 4)) % 4;
  return Buffer.concat([b, Buffer.alloc(n, fill)]);
}

function glb(json: object, bin?: Buffer): Buffer {
  const j = pad4(Buffer.from(JSON.stringify(json), 'utf8'), 0x20);
  const chunks: Buffer[] = [];
  const hdr = (len: number, type: number) => {
    const h = Buffer.alloc(8);
    h.writeUInt32LE(len, 0);
    h.writeUInt32LE(type, 4);
    return h;
  };
  chunks.push(hdr(j.length, 0x4e4f534a), j);
  if (bin) {
    const p = pad4(bin, 0);
    chunks.push(hdr(p.length, 0x004e4942), p);
  }
  const body = Buffer.concat(chunks);
  const head = Buffer.alloc(12);
  head.writeUInt32LE(0x46546c67, 0);
  head.writeUInt32LE(2, 4);
  head.writeUInt32LE(12 + body.length, 8);
  return Buffer.concat([head, body]);
}

const embedded = (img: Buffer) =>
  glb(
    { asset: { version: '2.0' }, bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: img.length }], images: [{ bufferView: 0, mimeType: 'image/png' }] },
    img,
  );

describe('check-assets texture dimensions', () => {
  it('fails a 2048px embedded PNG, naming file and image', () => {
    const errs = checkGlbTextures('big.glb', embedded(png(2048, 2048)));
    expect(errs).toHaveLength(1);
    expect(errs[0]).toContain('big.glb');
    expect(errs[0]).toContain('image 0');
  });
  it('passes a 512px embedded PNG', () => {
    expect(checkGlbTextures('ok.glb', embedded(png(512, 512)))).toEqual([]);
  });
  it('fails when only one dimension exceeds 1024', () => {
    expect(checkGlbTextures('wide.glb', embedded(png(1025, 16)))).toHaveLength(1);
  });
  it('decodes JPEG dimensions', () => {
    expect(imageDimensions(jpeg(640, 480))).toEqual({ width: 640, height: 480 });
    expect(checkGlbTextures('j.glb', embedded(jpeg(2048, 64)))).toHaveLength(1);
  });
  it('checks external images referenced by uri', () => {
    const g = glb({ asset: { version: '2.0' }, images: [{ uri: 'tex.png' }] });
    expect(checkGlbTextures('e.glb', g, () => png(2048, 8))).toHaveLength(1);
    expect(checkGlbTextures('e.glb', g, () => png(256, 256))).toEqual([]);
    expect(checkGlbTextures('e.glb', g, () => null)).toHaveLength(1);
  });
  it('passes a GLB with no textures', () => {
    expect(checkGlbTextures('none.glb', glb({ asset: { version: '2.0' } }))).toEqual([]);
  });
});

describe('check-assets audio files', () => {
  const okSizes = Object.fromEntries(AUDIO_FILES.map((n) => [n, 1000]));
  const okLedger = AUDIO_FILES.map((n) => `| \`${n}\` | Google AI Pro | licensed | none |`).join('\n');

  it('passes when every file exists, is small enough, and has a ledger row', () => {
    expect(checkAudioAssets(okSizes, okLedger)).toEqual([]);
  });
  it('allows a file exactly at the limit and rejects one byte over', () => {
    expect(checkAudioAssets({ ...okSizes, [AUDIO_FILES[0]]: MAX_AUDIO_BYTES }, okLedger)).toEqual([]);
    const errs = checkAudioAssets({ ...okSizes, [AUDIO_FILES[0]]: MAX_AUDIO_BYTES + 1 }, okLedger);
    expect(errs).toHaveLength(1);
    expect(errs[0]).toContain(AUDIO_FILES[0]);
  });
  it('reports a missing file', () => {
    const errs = checkAudioAssets({ ...okSizes, [AUDIO_FILES[1]]: null }, okLedger);
    expect(errs).toHaveLength(1);
    expect(errs[0]).toContain('missing');
  });
  it('reports a missing ledger row', () => {
    const errs = checkAudioAssets(okSizes, okLedger.split('\n').slice(1).join('\n'));
    expect(errs).toHaveLength(1);
    expect(errs[0]).toContain('ledger row');
  });
  it('ignores a file name that only appears outside a table row', () => {
    const errs = checkAudioAssets(okSizes, `${AUDIO_FILES[0]} is mentioned in prose\n${okLedger.split('\n').slice(1).join('\n')}`);
    expect(errs).toHaveLength(1);
  });
});
