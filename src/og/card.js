// The preview picture of a reply link: its headline, laid out where og.png has "Someone
// is laughing at this.", on the same card with no words on it (backdrop.png.bin, drawn
// by scripts/render-brand.mjs). X shows a link's picture and domain but no title, so
// the line has to be in the picture.
//
// JetBrains Mono is monospaced, so a line is as wide as its character count, and the
// layout needs no font engine. Keep this free of Worker APIs: test/og.test.js runs it.
import { characters } from '../features/phrase.js';

export const WIDTH = 1200;
export const HEIGHT = 630;
export const FONT_FAMILY = 'JetBrains Mono';
// resvg asks its caller for an image only at an http(s) address. Nothing is fetched:
// .invalid never resolves, and the painter hands resvg the bytes of backdrop.png.bin.
export const BACKDROP = 'https://card.invalid/backdrop.png';

// Where og.png's line sits: inside the 14px border, at left 46 and top 68. The right
// edge stops 40px short of the button, and the bottom 24px above the domain's bar.
const LEFT = 14 + 46;
const TOP = 14 + 68;
const RIGHT = 726;
const BOTTOM = 470;

// og.png's line is 120px. A longer one shrinks, 2px at a time, to 40px at the least.
const LARGEST = 120;
const SMALLEST = 40;
const STEP = 2;

// Per 1,000 units of font size, as in the font file (test/og.test.js reads them there):
// every character advances 600 and the line spaces them 50 closer (letter-spacing
// -0.05em); a line is 950 high (line-height 0.95), and the font reaches 1,020 above
// its baseline and 300 below. Integers keep the arithmetic exact.
const ADVANCE = 600;
const TRACKING = -50;
const LEADING = 950;
const ASCENT = 1020;
const DESCENT = 300;
// CSS centers the font's 1,320 units in each 950-unit line.
const FIRST_BASELINE = (LEADING - ASCENT - DESCENT) / 2 + ASCENT;

/** How many characters fit across at this size. */
function columnsAt(size) {
  return Math.floor((1000 * (RIGHT - LEFT) + TRACKING * size) / ((ADVANCE + TRACKING) * size));
}

/** How far down the card the baseline of each line falls. */
function baselines(count, size) {
  return Array.from({ length: count }, (_, i) => TOP + (size * (FIRST_BASELINE + i * LEADING)) / 1000);
}

function fits(count, size) {
  return 1000 * TOP + size * (FIRST_BASELINE + (count - 1) * LEADING + DESCENT) <= 1000 * BOTTOM;
}

/** Breaks the words into lines, or returns null when a word is wider than a line. */
function wrap(words, columns, breakWords) {
  const lines = [];
  let line = [];
  for (const word of words) {
    let rest = word;
    if (rest.length > columns && !breakWords) return null;
    if (line.length && line.length + 1 + rest.length <= columns) {
      line.push(' ', ...rest);
      continue;
    }
    if (line.length) lines.push(line);
    for (; rest.length > columns; rest = rest.slice(columns)) lines.push(rest.slice(0, columns));
    line = [...rest];
  }
  lines.push(line);
  return lines.map((cells) => cells.join(''));
}

/**
 * The largest size at which the text fits, its lines, and where each one sits. Words
 * are broken only when one is wider than a line at the smallest size. Text too long
 * for the card at all, which no reply link makes, is cut and marked with an ellipsis.
 */
export function layOut(text) {
  const words = text.split(' ').map((word) => [...characters(word)]);
  for (const breakWords of [false, true]) {
    for (let size = LARGEST; size >= SMALLEST; size -= STEP) {
      const lines = wrap(words, columnsAt(size), breakWords);
      if (lines && fits(lines.length, size)) return place(lines, size);
    }
  }
  let lines = wrap(words, columnsAt(SMALLEST), true);
  let count = lines.length;
  while (!fits(count, SMALLEST)) count -= 1;
  lines = lines.slice(0, count);
  lines[count - 1] = `${[...characters(lines[count - 1])].slice(0, columnsAt(SMALLEST) - 1).join('')}…`;
  return place(lines, SMALLEST);
}

function place(lines, size) {
  const y = baselines(lines.length, size);
  return { size, lines: lines.map((text, i) => ({ text, x: LEFT, y: y[i] })) };
}

const escape = (text) => text.replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`);

/** The picture as SVG. The renderer supplies BACKDROP and the font. */
export function cardSvg(headline) {
  const { size, lines } = layOut(headline);
  const rows = lines.map(({ text, x, y }) => `<text x="${x}" y="${y}">${escape(text)}</text>`);
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}">`,
    `<image width="${WIDTH}" height="${HEIGHT}" href="${BACKDROP}"/>`,
    `<g font-family="${FONT_FAMILY}" font-weight="800" font-size="${size}" letter-spacing="${(size * TRACKING) / 1000}" fill="#111">`,
    ...rows,
    '</g></svg>',
  ].join('');
}

/** What the picture shows, for og:image:alt. Base.astro has the one for og.png. */
export function altFor(headline) {
  return `A big red button that says HA, beside the words: ${headline}`;
}
