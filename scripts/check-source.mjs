// Source hygiene check: module length cap and no `any` types in src/. Exits 1 on any violation.
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const srcDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'src');
const MAX_LINES = 300;
// A module over the cap needs a comment in its first 10 lines starting with this marker.
const EXCEPTION_RE = /^\s*(\/\/|\/\*|\*).*line-limit-exception/i;
const ANY_RE = /(:\s*any\b|\bas\s+any\b|<\s*any\s*>|\bany\s*\[\]|<\s*any\s*[,>])/;

/** Blanks out comments and string/template literal contents, keeping line structure. */
export function stripNoise(text) {
  let out = '';
  let i = 0;
  while (i < text.length) {
    const c = text[i];
    const n = text[i + 1];
    if (c === '/' && n === '/') {
      while (i < text.length && text[i] !== '\n') i++;
    } else if (c === '/' && n === '*') {
      i += 2;
      while (i < text.length && !(text[i] === '*' && text[i + 1] === '/')) {
        if (text[i] === '\n') out += '\n';
        i++;
      }
      i += 2;
    } else if (c === '"' || c === "'" || c === '`') {
      out += c;
      i++;
      while (i < text.length && text[i] !== c) {
        if (text[i] === '\\') i++;
        else if (text[i] === '\n') out += '\n';
        i++;
      }
      out += c;
      i++;
    } else {
      out += c;
      i++;
    }
  }
  return out;
}

const errors = [];
for (const name of readdirSync(srcDir).filter((f) => f.endsWith('.ts'))) {
  const raw = readFileSync(join(srcDir, name), 'utf8');
  const lines = raw.split(/\r?\n/);
  const count = lines.at(-1) === '' ? lines.length - 1 : lines.length;
  if (count > MAX_LINES && !lines.slice(0, 10).some((l) => EXCEPTION_RE.test(l))) {
    errors.push(`src/${name} has ${count} lines (max ${MAX_LINES}) and no top-of-file "line-limit-exception" comment`);
  }
  stripNoise(raw)
    .split('\n')
    .forEach((line, idx) => {
      if (ANY_RE.test(line)) errors.push(`src/${name}:${idx + 1}: \`any\` type: ${line.trim()}`);
    });
}

if (errors.length > 0) {
  for (const e of errors) console.error(`check:source FAIL: ${e}`);
  process.exit(1);
}
console.log('check:source OK');
