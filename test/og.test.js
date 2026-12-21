// The preview picture of a reply link: its layout, its font, how it is drawn, and
// what is served when it cannot be. The Function itself runs in test/e2e/routes.spec.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { initWasm, Resvg } from '@resvg/resvg-wasm';
import { headlineFor, phraseFromUrl } from '../src/features/phrase.js';
import { altFor, cardSvg, layOut } from '../src/og/card.js';
import { codePoints, table } from '../src/og/font.js';
import { answerPicture, BRIEFLY, FOREVER, painter } from '../src/og/picture.js';

const file = (path) => new Uint8Array(readFileSync(new URL(path, import.meta.url)));
const font = file('../src/og/JetBrainsMono-ExtraBold.ttf.bin');
const backdrop = file('../src/og/backdrop.png.bin');
const ogPng = file('../public/og.png');
const wasm = readFileSync(new URL('../node_modules/@resvg/resvg-wasm/index_bg.wasm', import.meta.url));
// resvg starts once per process, so every test shares this painter.
const { canDraw, draw } = painter({ Resvg, initWasm, wasm, font, backdrop });

const at = (path) => phraseFromUrl(`https://bahahaha.com/at/${path}`);
const cells = (text) => [...new Intl.Segmenter('en', { granularity: 'grapheme' }).segment(text)].length;
const size = (png) => `${new DataView(png.buffer, png.byteOffset).getUint32(16)}x${new DataView(png.buffer, png.byteOffset).getUint32(20)}`;
const isPng = (png) => Buffer.from(png.subarray(0, 16)).equals(Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex'));

// Where the line may go: between the card's left margin and the button, and above
// the bar with the domain. A line is 0.55em per character plus 0.05em, because the
// letter-spacing of -0.05em is between characters. Each line descends 0.3em.
function assertInside({ size: px, lines }, label) {
  for (const { text, x } of lines) {
    assert.equal(x, 60, label);
    assert.ok(x + px * (0.55 * cells(text) + 0.05) <= 726, `${label}: "${text}" at ${px}px is too wide`);
  }
  assert.ok(lines.at(-1).y + 0.3 * px <= 470, `${label}: ${lines.length} lines at ${px}px run into the bar`);
  assert.ok(px >= 40 && px <= 120, `${label}: ${px}px`);
}

test('the layout numbers are the font file’s', () => {
  const head = table(font, 'head');
  const hhea = table(font, 'hhea');
  const hmtx = table(font, 'hmtx');
  assert.equal(head.getUint16(18), 1000, 'units per em');
  assert.equal(hhea.getInt16(4), 1020, 'ascent');
  assert.equal(hhea.getInt16(6), -300, 'descent');
  assert.equal(hhea.getInt16(8), 0, 'line gap');
  const advances = new Set();
  for (let i = 0; i < hhea.getUint16(34); i += 1) advances.add(hmtx.getUint16(4 * i));
  assert.deepEqual([...advances].sort(), [0, 600], 'every glyph is one cell wide, or a mark');
});

test('og.png’s own line lays out as og.png has it', () => {
  const { size: px, lines } = layOut('Someone is laughing at this.');
  assert.equal(px, 120);
  assert.deepEqual(
    lines.map(({ text }) => text),
    ['Someone is', 'laughing', 'at this.'],
  );
  // render-brand.mjs: top 14 + 68, and the 120px font centered in a 114px line.
  assert.ok(Math.abs(lines[0].y - (14 + 68 + (114 - 158.4) / 2 + 122.4)) < 1e-9, lines[0].y);
});

test('a phrase shrinks only as far as it must, and wraps between words', () => {
  const layout = (path) => layOut(headlineFor(at(path)));
  const congress = layout('us-congress');
  assert.equal(congress.size, 100);
  assert.deepEqual(
    congress.lines.map(({ text }) => text),
    ['Someone is', 'laughing at', 'us congress.'],
  );
  assert.equal(layout('it').size, 120);
  assert.ok(layout('your-crypto-pitch').size < 120);
});

test('no headline a link can make leaves the space for the line', () => {
  const words = ['a', 'ha', 'the', 'pitch', 'synergy', 'café', 'Ünïcödé', 'Łódź', 'Tom & Jerry’s', '“quoted”', '50%', 'supercalifragilisticexpialidocious', 'x'.repeat(60), '…'];
  let seed = 7;
  const random = (n) => {
    seed = (seed * 48271) % 2147483647;
    return seed % n;
  };
  const headlines = [headlineFor(''), headlineFor(at('a'.repeat(10000))), headlineFor(at('ab-'.repeat(100)))];
  for (let i = 0; i < 3000; i += 1) {
    const phrase = Array.from({ length: 1 + random(30) }, () => words[random(words.length)]).join('-');
    headlines.push(headlineFor(at(encodeURIComponent(phrase))));
  }
  for (const headline of headlines) {
    const layout = layOut(headline);
    assertInside(layout, headline);
    // Every character is drawn, and nothing is added.
    const drawn = layout.lines.map(({ text }) => text).join('');
    assert.equal(drawn.replaceAll(' ', ''), headline.replaceAll(' ', ''), headline);
  }
});

test('a word wider than a line is broken, not run off the card', () => {
  const layout = layOut(headlineFor(at('a'.repeat(87))));
  assertInside(layout, 'a run of 87');
  assert.ok(layout.lines.some(({ text }) => /^a+$/.test(text)));
});

test('text longer than any headline is cut to fit and marked', () => {
  const layout = layOut('word '.repeat(300).trim());
  assertInside(layout, 'three hundred words');
  assert.match(layout.lines.at(-1).text, /…$/);
});

test('the line is text in the picture, never markup', () => {
  const svg = cardSvg('Someone is laughing at Tom & Jerry’s "big" <plan>.');
  for (const escaped of ['Tom &#38; Jerry’s', '&#34;big&#34; &#60;plan&#62;.']) {
    assert.ok(svg.includes(`>${escaped}</text>`), svg);
  }
  assert.equal(svg.split('<text').length - 1, layOut('Someone is laughing at Tom & Jerry’s "big" <plan>.').lines.length);
  assert.equal(svg.match(/<(?!\/)/g).length, 3 + svg.split('<text').length - 1);
});

test('the font draws accented Latin and typographic marks, and nothing else is tried', () => {
  const glyphs = codePoints(font);
  assert.equal(glyphs.size, 405);
  for (const character of 'aZ09 &"\'’“”…—–€éñüßŁőĞẞ') {
    assert.ok(glyphs.has(character.codePointAt(0)), character);
  }
  assert.ok(canDraw('Someone is laughing at Łódź & “café”…'));
  for (const text of ['to the moon 🚀', 'これは何', 'Ж', 'a\u200db', '👨‍👩‍👧‍👦']) {
    assert.equal(canDraw(text), false, text);
  }
});

test('a picture is a 1200x630 PNG', async () => {
  const started = performance.now();
  const png = await draw(headlineFor(at('your-crypto-pitch')));
  console.log(`# drew a picture in ${Math.round(performance.now() - started)} ms`);
  assert.ok(isPng(png));
  assert.equal(size(png), '1200x630');
});

test('the picture of og.png’s line is og.png', async () => {
  const pixels = (png) => {
    const href = 'https://card.invalid/x.png';
    const resvg = new Resvg(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630"><image width="1200" height="630" href="${href}"/></svg>`);
    resvg.resolveImage(href, png);
    return resvg.render().pixels;
  };
  const drawn = pixels(await draw('Someone is laughing at this.'));
  const original = pixels(ogPng);
  let differing = 0;
  let outside = 0;
  for (let i = 0; i < drawn.length; i += 4) {
    const gap = Math.max(...[0, 1, 2].map((c) => Math.abs(drawn[i + c] - original[i + c])));
    const x = (i / 4) % 1200;
    const y = Math.floor(i / 4 / 1200);
    if (gap > 64) differing += 1;
    if (gap > 0 && !(x >= 60 && x < 726 && y >= 82 && y < 470)) outside += 1;
  }
  // Two renderers smooth a letter's edge differently, and that is all.
  assert.ok(differing / (1200 * 630) < 0.002, `${differing} pixels differ`);
  assert.equal(outside, 0, 'pixels outside the line');
});

test('the picture’s alt text says what it shows', () => {
  assert.equal(
    altFor(headlineFor('')),
    'A big red button that says HA, beside the words: Someone is laughing at this.',
  );
});

/** What answerPicture is handed, with records of what it did. */
function tools({ drawn = new Uint8Array([1, 2, 3]), kept, drawable = true, matchFails = false } = {}) {
  const record = { drew: [], put: [], plain: 0 };
  return {
    record,
    canDraw: () => drawable,
    draw: async (headline) => {
      record.drew.push(headline);
      if (drawn instanceof Error) throw drawn;
      return drawn;
    },
    plain: async () => {
      record.plain += 1;
      return new Response(ogPng);
    },
    cache: {
      match: async (key) => {
        if (matchFails) throw new Error('no cache');
        return kept?.(key);
      },
      put: async (key, response) => record.put.push([key, await response.arrayBuffer()]),
    },
    later: (promise) => promise,
  };
}
const ask = (path, given) => answerPicture(new Request(`https://bahahaha.com${path}`), given);
const bytes = async (response) => new Uint8Array(await response.arrayBuffer());

test('a picture is drawn, kept under one address per phrase, and marked as never changing', async () => {
  const given = tools();
  const response = await ask('/og/Your_crypto+pitch.png?utm=x', given);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('Content-Type'), 'image/png');
  assert.equal(response.headers.get('Cache-Control'), FOREVER);
  assert.deepEqual(await bytes(response), new Uint8Array([1, 2, 3]));
  assert.deepEqual(given.record.drew, ['Someone is laughing at Your crypto pitch.']);
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(
    given.record.put.map(([key]) => key),
    ['https://bahahaha.com/og/Your-crypto-pitch.png'],
  );
});

test('a picture keeps the capitals and apostrophes of its phrase, under one address', async () => {
  // An old link with a curly apostrophe still shows one.
  const pictures = {
    "/og/Tom's-pitch.png": ["Someone is laughing at Tom's pitch.", 'https://bahahaha.com/og/Tom%27s-pitch.png'],
    '/og/Tom%27s-pitch.png': ["Someone is laughing at Tom's pitch.", 'https://bahahaha.com/og/Tom%27s-pitch.png'],
    '/og/Tom%E2%80%99s-pitch.png': ['Someone is laughing at Tom’s pitch.', 'https://bahahaha.com/og/Tom%E2%80%99s-pitch.png'],
  };
  for (const [path, [line, key]] of Object.entries(pictures)) {
    const given = tools();
    await ask(path, given);
    await new Promise((resolve) => setImmediate(resolve));
    assert.deepEqual(given.record.drew, [line], path);
    assert.deepEqual(given.record.put.map(([kept]) => kept), [key], path);
  }
  assert.ok(canDraw("Someone is laughing at Tom's pitch."), 'the font has the apostrophe');
});

test('a kept picture is served without drawing it again', async () => {
  const given = tools({ kept: () => new Response('kept') });
  const response = await ask('/og/your-crypto-pitch.png', given);
  assert.equal(await response.text(), 'kept');
  assert.deepEqual(given.record.drew, []);
});

test('a cache that fails does not stop the drawing', async () => {
  const given = tools({ matchFails: true });
  const response = await ask('/og/your-crypto-pitch.png', given);
  assert.equal(response.headers.get('Cache-Control'), FOREVER);
  assert.equal(given.record.drew.length, 1);
});

test('when drawing fails, the answer is og.png, briefly, and the phrase is not logged', async (t) => {
  const logged = t.mock.method(console, 'error', () => {});
  const given = tools({ drawn: new Error('out of memory') });
  const response = await ask('/og/a-secret-phrase.png', given);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('Content-Type'), 'image/png');
  assert.equal(response.headers.get('Cache-Control'), BRIEFLY);
  assert.deepEqual(await bytes(response), ogPng);
  assert.deepEqual(given.record.put, []);
  assert.equal(logged.mock.callCount(), 1);
  assert.doesNotMatch(String(logged.mock.calls[0].arguments), /secret/);
});

test('a phrase it cannot draw, or no phrase, is og.png', async () => {
  for (const [path, drawable] of [
    ['/og/to-the-moon-%F0%9F%9A%80.png', false],
    ['/og/---.png', true],
    ['/og/.png', true],
    ['/og/your-crypto-pitch.jpg', true],
    ['/og/', true],
  ]) {
    const given = tools({ drawable });
    const response = await ask(path, given);
    assert.equal(response.status, 200, path);
    assert.equal(response.headers.get('Cache-Control'), BRIEFLY, path);
    assert.deepEqual(await bytes(response), ogPng, path);
    assert.deepEqual(given.record.drew, [], path);
  }
});
