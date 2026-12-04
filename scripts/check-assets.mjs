// Asset budget and ledger check. Exits 1 on any violation.
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const assetsDir = join(root, 'public', 'assets');
const sleighPath = join(assetsDir, 'sleigh.glb');
const ledgerPath = join(root, 'ASSETS.md');

const MAX_SLEIGH_BYTES = 2_097_152;
const MAX_TOTAL_BYTES = 10 * 1024 * 1024;

function totalSize(dir) {
  let total = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name);
    total += entry.isDirectory() ? totalSize(p) : statSync(p).size;
  }
  return total;
}

const MAX_TEXTURE_PX = 1024;

/** Returns {width, height} for a PNG or JPEG buffer, or null if unrecognised. */
export function imageDimensions(buf) {
  if (buf.length >= 24 && buf.readUInt32BE(0) === 0x89504e47 && buf.readUInt32BE(4) === 0x0d0a1a0a) {
    return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
  }
  if (buf.length >= 4 && buf[0] === 0xff && buf[1] === 0xd8) {
    let o = 2;
    while (o + 4 <= buf.length) {
      if (buf[o] !== 0xff) { o++; continue; }
      const m = buf[o + 1];
      if (m === 0xff) { o++; continue; }
      if (m === 0xd8 || m === 0x01 || (m >= 0xd0 && m <= 0xd7)) { o += 2; continue; }
      const len = buf.readUInt16BE(o + 2);
      const isSof = m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc;
      if (isSof) {
        if (o + 9 > buf.length) return null;
        return { height: buf.readUInt16BE(o + 5), width: buf.readUInt16BE(o + 7) };
      }
      o += 2 + len;
    }
  }
  return null;
}

/** Splits a GLB buffer into its parsed JSON chunk and BIN chunk (may be null). */
export function parseGlb(buf) {
  if (buf.length < 20 || buf.readUInt32LE(0) !== 0x46546c67) throw new Error('not a GLB file');
  let o = 12;
  let json = null;
  let bin = null;
  while (o + 8 <= buf.length) {
    const len = buf.readUInt32LE(o);
    const type = buf.readUInt32LE(o + 4);
    const data = buf.subarray(o + 8, o + 8 + len);
    if (type === 0x4e4f534a) json = JSON.parse(data.toString('utf8'));
    else if (type === 0x004e4942 && bin === null) bin = data;
    o += 8 + len + ((4 - (len % 4)) % 4);
  }
  if (!json) throw new Error('GLB has no JSON chunk');
  return { json, bin };
}

/**
 * Checks every glTF image against the texture limit. `readExternal(uri)` returns a
 * Buffer for a non-data uri. Returns a list of error strings.
 */
export function checkGlbTextures(name, glbBuf, readExternal = () => null) {
  const errs = [];
  let parsed;
  try {
    parsed = parseGlb(glbBuf);
  } catch (e) {
    return [`${name}: ${e.message}`];
  }
  const { json, bin } = parsed;
  (json.images ?? []).forEach((img, i) => {
    const label = `${name} image ${i}${img.name ? ` "${img.name}"` : ''}`;
    let data = null;
    if (typeof img.bufferView === 'number') {
      const bv = (json.bufferViews ?? [])[img.bufferView];
      if (bv && bin) {
        const start = bv.byteOffset ?? 0;
        data = bin.subarray(start, start + bv.byteLength);
      }
    } else if (typeof img.uri === 'string') {
      if (img.uri.startsWith('data:')) {
        const comma = img.uri.indexOf(',');
        data = Buffer.from(img.uri.slice(comma + 1), img.uri.slice(0, comma).includes(';base64') ? 'base64' : 'utf8');
      } else {
        data = readExternal(decodeURIComponent(img.uri));
      }
    }
    if (!data) { errs.push(`${label}: image data could not be read`); return; }
    const dim = imageDimensions(data);
    if (!dim) { errs.push(`${label}: not a decodable PNG or JPEG`); return; }
    if (dim.width > MAX_TEXTURE_PX || dim.height > MAX_TEXTURE_PX) {
      errs.push(`${label} is ${dim.width}x${dim.height}, over the ${MAX_TEXTURE_PX}px limit`);
    }
  });
  return errs;
}

export const AUDIO_FILES = ['music-menu.mp3', 'music-gameplay.mp3', 'string-gameover.mp3'];
export const MAX_AUDIO_BYTES = 3_670_016; // 3.5 MiB per audio file

/**
 * Checks the shipped audio files. `sizes` maps each file name to its size in bytes
 * (missing or null = file absent); `ledger` is the text of ASSETS.md. Returns error strings.
 */
export function checkAudioAssets(sizes, ledger) {
  const errs = [];
  const rows = ledger.split(/\r?\n/).filter((line) => line.trimStart().startsWith('|'));
  for (const name of AUDIO_FILES) {
    const size = sizes[name];
    if (typeof size !== 'number') errs.push(`public/assets/audio/${name} is missing`);
    else if (size > MAX_AUDIO_BYTES) errs.push(`${name} is ${size} bytes, over the ${MAX_AUDIO_BYTES} byte limit`);
    if (!rows.some((line) => line.includes(name))) errs.push(`ASSETS.md has no ${name} ledger row`);
  }
  return errs;
}

function listGlbs(dir) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...listGlbs(p));
    else if (entry.name.toLowerCase().endsWith('.glb')) out.push(p);
  }
  return out;
}

function main() {  const errors = [];

  if (!existsSync(sleighPath)) {
    errors.push('public/assets/sleigh.glb is missing');
  } else {
    const size = statSync(sleighPath).size;
    if (size > MAX_SLEIGH_BYTES) {
      errors.push(`sleigh.glb is ${size} bytes, over the ${MAX_SLEIGH_BYTES} byte limit`);
    }
  }

  if (existsSync(assetsDir)) {
    const total = totalSize(assetsDir);
    if (total > MAX_TOTAL_BYTES) {
      errors.push(`public/assets totals ${total} bytes, over the ${MAX_TOTAL_BYTES} byte limit`);
    }
  }

  const ledger = existsSync(ledgerPath) ? readFileSync(ledgerPath, 'utf8') : '';
  const hasRow = ledger
    .split(/\r?\n/)
    .some((line) => line.trimStart().startsWith('|') && line.includes('sleigh.glb'));
  if (!hasRow) {
    errors.push('ASSETS.md has no sleigh.glb ledger row');
  }

  const audioSizes = {};
  for (const name of AUDIO_FILES) {
    const p = join(assetsDir, 'audio', name);
    audioSizes[name] = existsSync(p) ? statSync(p).size : null;
  }
  errors.push(...checkAudioAssets(audioSizes, ledger));

  if (existsSync(assetsDir)) {
    for (const glb of listGlbs(assetsDir)) {
      const rel = glb.slice(assetsDir.length + 1).replace(/\\/g, '/');
      errors.push(...checkGlbTextures(rel, readFileSync(glb), (uri) => {
        const p = join(dirname(glb), uri);
        return existsSync(p) ? readFileSync(p) : null;
      }));
    }
  }
  if (errors.length > 0) {
    for (const e of errors) console.error(`check:assets FAIL: ${e}`);
    process.exit(1);
  }
  console.log('check:assets OK');
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main();
