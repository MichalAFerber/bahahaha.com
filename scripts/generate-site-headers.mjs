// Turns the `/*` block of public/_headers into a module the Pages Function imports.
// Pages applies _headers to static files only, so a Function has to send the same
// set itself (DS §12). Generating it keeps public/_headers the only written copy.
// `npm run build` runs this first; the output is not committed.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const source = readFileSync(new URL('../public/_headers', import.meta.url), 'utf8');
const set = {};
const removed = [];
let inBlock = false;

for (const line of source.split('\n')) {
  if (!line.trim() || line.startsWith('#')) continue;
  if (!/^\s/.test(line)) {
    inBlock = line.trim() === '/*';
  } else if (inBlock && line.trim().startsWith('! ')) {
    removed.push(line.trim().slice(2));
  } else if (inBlock) {
    const colon = line.indexOf(':');
    set[line.slice(0, colon).trim()] = line.slice(colon + 1).trim();
  }
}

if (!set['Content-Security-Policy'] || removed.length === 0) {
  throw new Error('public/_headers: the /* block has no CSP or no "!" line. Not generating.');
}

const target = new URL('../src/generated/', import.meta.url);
mkdirSync(target, { recursive: true });
writeFileSync(
  new URL('site-headers.js', target),
  [
    '// Generated from public/_headers by scripts/generate-site-headers.mjs. Do not edit.',
    'export const SITE_HEADERS = ' + JSON.stringify(set, null, 2) + ';',
    'export const REMOVED_HEADERS = ' + JSON.stringify(removed) + ';',
    '',
  ].join('\n'),
);
console.log(`site-headers.js: ${Object.keys(set).length} headers set, ${removed.length} removed`);
