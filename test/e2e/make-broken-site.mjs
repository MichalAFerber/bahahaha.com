// Copies the built site to .wrangler/broken-site, then makes the Pages Function's
// phrase module throw. The browser bundle in dist keeps the working one, which is
// how a fault in the Function looks to a visitor.
import { appendFileSync, cpSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

const copy = '.wrangler/broken-site';
rmSync(copy, { recursive: true, force: true });
for (const path of ['dist', 'functions', 'src/features', 'src/generated', 'wrangler.jsonc']) {
  cpSync(path, `${copy}/${path}`, { recursive: true });
}

const phraseModule = `${copy}/src/features/phrase.js`;
const source = readFileSync(phraseModule, 'utf8');
const broken = source.replace(/export function phraseFromUrl\(href\) \{/, '$&\n  fail();');
if (broken === source) throw new Error('phraseFromUrl was not found, so nothing was broken');
writeFileSync(phraseModule, broken);
appendFileSync(phraseModule, "\nfunction fail() {\n  throw new Error('broken on purpose');\n}\n");
