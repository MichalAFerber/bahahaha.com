// The phrase in a reply link, and the number of the laugh it plays: read them out of
// an address, tidy the phrase, and build an address back. This file runs in two
// places—the browser (reply-link.js and laugh.js) and the Pages Functions that write
// the preview card and draw its picture (functions/)—so the card, the picture, the
// page, and the button can never disagree. Keep it free of DOM and Worker APIs.
//
// A reply link is /at/<phrase>, or /<n>/at/<phrase> to play laugh n on every press.
// n is a clip's permanent number in laugh-clips.js. Any other first part, such as 0,
// 16, -3, 1.5, or a word, is no laugh: the link shows its phrase and plays the usual
// escalation, and its address is written back as plain /at/<phrase>.
import { CLIPS } from './laugh-clips.js';

export const SITE_ORIGIN = 'https://bahahaha.com';

const MAX_PHRASE = 88; // what the headline shows
const MAX_SLUG = 80; // what the link maker writes

// Control characters, broken characters, and invisible ones, among them the marks
// that reverse text direction. The joiners U+200C and U+200D stay: emoji families
// and several scripts need them.
const INVISIBLE = /(?![\u200c\u200d])[\p{Cc}\p{Cf}\p{Cs}\ufffd]/gu;
const SOMETHING_TO_READ = /[\p{L}\p{N}\p{P}\p{S}]/u;

// Letters, accents, digits, apostrophes, and emoji survive in a slug. The rest is a gap.
const NOT_IN_A_SLUG =
  /[^\p{L}\p{M}\p{N}\p{Extended_Pictographic}\p{Emoji_Modifier}\p{Regional_Indicator}'\u200c\u200d]+/gu;
const WORTH_A_LINK = /[\p{L}\p{N}\p{Extended_Pictographic}\p{Regional_Indicator}]/u;

/** Whole characters, so a cut never lands inside an emoji. */
export function* characters(text) {
  if (!Intl.Segmenter) return yield* text;
  const segmenter = new Intl.Segmenter('en', { granularity: 'grapheme' });
  for (const { segment } of segmenter.segment(text)) yield segment;
}

/** Cuts to `max` code points, at a word boundary when there is one. */
function clip(text, max, gap) {
  let cut = '';
  let length = 0;
  for (const character of characters(text)) {
    length += [...character].length;
    if (length > max) {
      const lastGap = cut.lastIndexOf(gap);
      if (character !== gap && lastGap > 0) return cut.slice(0, lastGap);
      return cut || [...text].slice(0, max).join('');
    }
    cut += character;
  }
  return text;
}

/** decodeURIComponent, except that a broken escape is dropped instead of thrown. */
function decode(value) {
  return value.replace(/(?:%[0-9a-f]{2})+/gi, (escapes) => {
    const bytes = escapes.slice(1).split('%');
    return new TextDecoder().decode(Uint8Array.from(bytes, (hex) => parseInt(hex, 16)));
  });
}

function tidy(value) {
  const text = value
    .replace(/[\s_-]+/g, ' ')
    .replace(INVISIBLE, '')
    .replace(/[<>]/g, '')
    .replace(/ {2,}/g, ' ')
    .trim();
  return SOMETHING_TO_READ.test(text) ? text : '';
}

/** The parts of a path, and where its phrase starts: after /at/ or /<n>/at/, or -1. */
function readPath(pathname) {
  const parts = pathname.split('/').filter(Boolean);
  if (parts[0] === 'at') return { parts, start: 1 };
  if (parts[1] === 'at') return { parts, start: 2 };
  return { parts, start: -1 };
}

const NUMBERS = new Set(CLIPS.map((clip) => clip.n));

/** n, when it is the number of a laugh, and 0 when it is not. */
const clipNumber = (n) => (NUMBERS.has(Number(n)) ? Number(n) : 0);

/** The number of the one laugh an address plays, or 0 for the usual escalation. */
export function clipFromUrl(href) {
  const { parts, start } = readPath(new URL(href).pathname);
  return start === 2 && /^\d+$/.test(parts[0]) ? clipNumber(parts[0]) : 0;
}

/** The phrase an address names, ready to show, or '' when it names none. */
export function phraseFromUrl(href) {
  const { pathname, searchParams } = new URL(href);
  const { parts, start } = readPath(pathname);
  const fromPath = start > 0 ? decode(parts.slice(start).join('/').replaceAll('+', ' ')) : '';
  const phrase = tidy(searchParams.get('at') || fromPath);
  if ([...phrase].length <= MAX_PHRASE) return phrase;
  return `${clip(phrase, MAX_PHRASE - 1, ' ')}…`;
}

export function headlineFor(phrase) {
  if (!phrase) return 'Someone is laughing at this.';
  return `Someone is laughing at ${phrase}${/[.!?…]$/.test(phrase) ? '' : '.'}`;
}

export function titleFor(phrase) {
  return `bahahaha.com — ${headlineFor(phrase)}`;
}

const slugOf = (phrase) => encodeURIComponent(phrase.replaceAll(' ', '-'));

/**
 * The address that shows this phrase (a slug, or a phrase from phraseFromUrl) and,
 * when n is the number of a laugh, plays that laugh. With no phrase and no laugh it
 * is the home page; with a laugh and no phrase it ends in /at/, as /14/at/ does.
 */
export function linkFor(phrase, n = 0) {
  const number = clipNumber(n);
  if (!phrase && !number) return `${SITE_ORIGIN}/`;
  // Chat apps leave an apostrophe at the end out of the link they make, but not %27.
  const slug = phrase ? slugOf(phrase).replace(/'(?='*$)/g, '%27') : '';
  return `${SITE_ORIGIN}${number ? `/${number}` : ''}/at/${slug}`;
}

/**
 * The address of the preview picture that shows this phrase. No one reads it, so
 * every apostrophe goes as %27, and an app that puts the address in quotes, as in
 * CSS's url('…'), cannot take one for the end of it.
 */
export function pictureFor(phrase) {
  if (!phrase) return `${SITE_ORIGIN}/og.png`;
  return `${SITE_ORIGIN}/og/${slugOf(phrase).replaceAll("'", '%27')}.png`;
}

/** The phrase a picture's address names, read by the same rules as a reply link. */
export function phraseFromPicture(href) {
  const slug = new URL(href).pathname.match(/^\/og\/(.+)\.png$/)?.[1];
  return slug ? phraseFromUrl(`${SITE_ORIGIN}/at/${slug}`) : '';
}

/**
 * Turns typed text into the last part of a link, or '' when nothing usable is left.
 * Capitals and apostrophes stay. A phone's curly apostrophe (‘ or ’) is written straight, so
 * the link shows ' and not %E2%80%99, and straight quotation marks are dropped.
 */
export function slugify(text) {
  const slug = text
    .replace(/[‘’]/g, "'")
    .replaceAll('"', '')
    .replace(NOT_IN_A_SLUG, '-')
    .replace(/^-|-$/g, '');
  return WORTH_A_LINK.test(slug) ? clip(slug, MAX_SLUG, '-') : '';
}
