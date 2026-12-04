// Serves dist/ from the /kiro-shift/ subpath (GitHub Pages project site) and
// verifies the built game loads from there. Requirements 12.1, 12.2.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const dist = join(root, 'dist');
const PREFIX = '/kiro-shift/';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.map': 'application/json',
};

const errors = [];
const fail = (msg) => errors.push(msg);

async function handle(req, res) {
  try {
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    if (!pathname.startsWith(PREFIX)) {
      res.writeHead(404).end('Not found');
      return;
    }
    let rel = pathname.slice(PREFIX.length);
    if (rel === '' || rel.endsWith('/')) rel += 'index.html';
    const file = normalize(join(dist, rel));
    if (file !== dist && !file.startsWith(dist + sep)) {
      res.writeHead(403).end('Forbidden');
      return;
    }
    if (!(await stat(file)).isFile()) throw new Error('not a file');
    const body = await readFile(file);
    res.writeHead(200, {
      'Content-Type': TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream',
      'Content-Length': body.length,
    });
    res.end(body);
  } catch {
    res.writeHead(404).end('Not found');
  }
}

async function get(base, path) {
  const res = await fetch(base + path);
  const buf = Buffer.from(await res.arrayBuffer());
  return { status: res.status, buf };
}

async function main() {
  let html;
  try {
    html = await readFile(join(dist, 'index.html'), 'utf8');
  } catch {
    fail('dist/index.html not found; run vite build first');
    return;
  }

  // Collect every src/href reference in index.html.
  const refs = [...html.matchAll(/\b(?:src|href)\s*=\s*["']([^"']*)["']/gi)].map((m) => m[1]);
  for (const ref of refs) {
    if (ref.startsWith('#') || ref.startsWith('data:')) continue;
    if (ref.startsWith('/') || /^[a-z][a-z0-9+.-]*:/i.test(ref) || ref.startsWith('//')) {
      fail(`index.html references a non-relative URL: ${ref}`);
    }
  }

  const scriptRefs = [...html.matchAll(/<script\b[^>]*\bsrc\s*=\s*["']([^"']+)["']/gi)].map((m) => m[1]);
  if (scriptRefs.length === 0) {
    fail('index.html references no built JS bundle');
    return;
  }

  const server = createServer(handle);
  await new Promise((ok, bad) => {
    server.once('error', bad);
    server.listen(0, '127.0.0.1', ok);
  });
  try {
    const { port } = server.address();
    const base = `http://127.0.0.1:${port}${PREFIX}`;
    const clean = (p) => p.replace(/^\.\//, '');

    const targets = ['index.html', ...scriptRefs.map(clean), 'assets/sleigh.glb'];
    let bundle = null;
    for (const t of targets) {
      const { status, buf } = await get(base, t);
      if (status !== 200) fail(`${PREFIX}${t} returned HTTP ${status}, expected 200`);
      else if (t === clean(scriptRefs[0])) bundle = buf.toString('utf8');
    }

    // The bundle must resolve the GLB relative to the './' base.
    if (bundle !== null) {
      // Vite inlines BASE_URL into assetUrl's default base: (e,t=`./`){t.endsWith(`/`)...
      if (!/=\s*([`"'])\.\/\1\s*\)\s*\{[^}]{0,40}endsWith/.test(bundle)) {
        fail("built bundle's assetUrl does not default its base to './'");
      }
      if (!bundle.includes('assets/sleigh.glb')) {
        fail('built bundle does not reference assets/sleigh.glb');
      }
      if (/["'`]\/assets\/sleigh\.glb["'`]/.test(bundle)) {
        fail('built bundle references an absolute /assets/sleigh.glb');
      }
    }
  } finally {
    await new Promise((ok) => server.close(ok));
    server.closeAllConnections?.();
  }
}

try {
  await main();
} catch (e) {
  fail(`unexpected error: ${e?.stack ?? e}`);
}

if (errors.length > 0) {
  console.error('check-subpath failed:');
  for (const e of errors) console.error(`  - ${e}`);
  process.exit(1);
}
console.log(`check-subpath OK: index.html, bundle and assets/sleigh.glb served from ${PREFIX}`);
