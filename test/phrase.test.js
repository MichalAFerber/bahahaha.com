// The phrase rules that the browser and the Pages Function share.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  clipFromUrl,
  headlineFor,
  linkFor,
  phraseFromPicture,
  phraseFromUrl,
  pictureFor,
  slugify,
} from '../src/features/phrase.js';

const at = (path) => phraseFromUrl(`https://bahahaha.com/at/${path}`);
const points = (text) => [...text].length;

test('an address names a phrase', () => {
  assert.equal(at('your-crypto-pitch'), 'your crypto pitch');
  assert.equal(at('your_crypto+pitch/'), 'your crypto pitch');
  assert.equal(at('C%2B%2B'), 'C++');
  assert.equal(at('50%25-off'), '50% off');
  assert.equal(phraseFromUrl('https://bahahaha.com/?at=your+crypto-pitch'), 'your crypto pitch');
  assert.equal(phraseFromUrl('https://bahahaha.com/?at=50%2525'), '50%25', 'decoded once, not twice');
});

test('an address with nothing to show names none', () => {
  for (const path of ['', '/', '---', '%20', '%00', '%E2%80%8D', '%F0%9F', '<>']) {
    assert.equal(at(path), '', path);
  }
  assert.equal(phraseFromUrl('https://bahahaha.com/docs/'), '');
  assert.equal(headlineFor(''), 'Someone is laughing at this.');
});

test('a headline gets a period unless it has an ending', () => {
  assert.equal(headlineFor('your pitch'), 'Someone is laughing at your pitch.');
  for (const phrase of ['what?', 'no!', 'fine.', 'well…']) {
    assert.equal(headlineFor(phrase), `Someone is laughing at ${phrase}`);
  }
});

test('broken escapes are dropped and never throw', () => {
  assert.equal(at('a%20b%ZZ'), 'a b%ZZ');
  assert.equal(at('100%'), '100%');
  assert.equal(at('ok%E2%82'), 'ok');
  assert.equal(at('%C3%28'), '(');
});

test('control, direction, and other invisible characters are removed', () => {
  const hidden = ['\u0000', '\u0007', '\u001b', '\u0085', '\u00ad', '\u061c', '\u200b', '\u200e', '\u200f'];
  for (let code = 0x202a; code <= 0x202e; code += 1) hidden.push(String.fromCodePoint(code));
  for (let code = 0x2060; code <= 0x206f; code += 1) {
    if (code !== 0x2065) hidden.push(String.fromCodePoint(code)); // 2065 is unassigned
  }
  hidden.push('\ufeff', '\u{e0041}');
  for (const character of hidden) {
    const code = character.codePointAt(0).toString(16);
    assert.equal(at(`ha${encodeURIComponent(character)}ha`).replace(' ', ''), 'haha', code);
  }
});

test('a long phrase is cut at a word and marked', () => {
  const phrase = at('very-'.repeat(2000));
  assert.ok(points(phrase) <= 88, `${points(phrase)} characters`);
  assert.match(phrase, /^(very )+very…$/);
  assert.equal(at('a'.repeat(10000)), `${'a'.repeat(87)}…`);
});

test('a cut never splits an emoji', () => {
  const family = '👨‍👩‍👧‍👦'; // seven code points, one character
  const phrase = at(encodeURIComponent(family.repeat(50)));
  assert.equal(phrase, `${family.repeat(12)}…`);
  assert.equal(slugify(family.repeat(17)), family.repeat(11));
  assert.equal(slugify('🚀'.repeat(60)).length, 120, 'sixty rockets are sixty characters');
});

test('a slug is cut between words', () => {
  const slug = slugify('synergy '.repeat(15));
  assert.equal(slug, Array(10).fill('synergy').join('-'));
  assert.ok(points(slug) <= 80);
  // The 80th character is inside a word here, so that word goes.
  assert.equal(slugify(`${'a'.repeat(70)} ${'b'.repeat(30)}`), 'a'.repeat(70));
});

test('emoji make a link, and a phrase with nothing usable does not', () => {
  assert.equal(slugify('🚀🌕'), '🚀🌕');
  assert.equal(slugify('To the moon 🚀!'), 'To-the-moon-🚀');
  for (const text of ['', '   ', '!!!', '-_-', '\u200d', "'''", '’']) assert.equal(slugify(text), '', text);
});

test('the link maker keeps capitals and apostrophes, and drops straight quotation marks', () => {
  assert.equal(slugify('US Congress'), 'US-Congress');
  assert.equal(slugify("Tom's pitch"), "Tom's-pitch");
  assert.equal(slugify('Tom’s pitch'), "Tom's-pitch", 'a phone’s curly apostrophe is written straight');
  assert.equal(slugify('rock ‘n’ roll'), "rock-'n'-roll", 'a phone’s opening curly apostrophe is written straight too');
  assert.equal(slugify("rock 'n' roll"), "rock-'n'-roll");
  assert.equal(slugify('Bob said "no"'), 'Bob-said-no');
  assert.equal(slugify("Bob's “quick” question"), "Bob's-quick-question");
  // Still at most 80 characters, cut between words.
  assert.equal(slugify("Tom's ".repeat(20)), Array(13).fill("Tom's").join('-'));
});

test('a link the link maker writes shows what was typed', () => {
  assert.equal(linkFor(slugify('US Congress')), 'https://bahahaha.com/at/US-Congress');
  assert.equal(linkFor(slugify('Tom’s pitch')), "https://bahahaha.com/at/Tom's-pitch");
  assert.equal(linkFor(slugify("Tom's pitch"), 14), "https://bahahaha.com/14/at/Tom's-pitch");
  assert.equal(phraseFromUrl("https://bahahaha.com/at/Tom's-pitch"), "Tom's pitch");
  assert.equal(phraseFromUrl("https://bahahaha.com/14/at/Tom's-pitch"), "Tom's pitch");
  for (const typed of ['US Congress', "Tom's pitch", 'Tom’s pitch', "rock 'n' roll", 'rock ‘n’ roll', "the bosses'", "'tis"]) {
    for (const n of [0, 14]) {
      const link = linkFor(slugify(typed), n);
      assert.equal(phraseFromUrl(link), typed.replace(/[‘’]/g, "'"), link);
      assert.equal(clipFromUrl(link), n, link);
    }
  }
});

test('an apostrophe at the end of a link goes as %27, which chat apps keep in the link', () => {
  assert.equal(slugify("the bosses'"), "the-bosses'");
  assert.equal(linkFor(slugify("the bosses'")), 'https://bahahaha.com/at/the-bosses%27');
  assert.equal(linkFor(slugify("the bosses'"), 14), 'https://bahahaha.com/14/at/the-bosses%27');
  assert.equal(linkFor("the bosses''"), 'https://bahahaha.com/at/the-bosses%27%27');
  assert.equal(phraseFromUrl('https://bahahaha.com/at/the-bosses%27'), "the bosses'");
  assert.equal(phraseFromUrl("https://bahahaha.com/at/the-bosses'"), "the bosses'");
  // A cut that ends at an apostrophe gets the same treatment.
  const slug = slugify(`${'a'.repeat(70)} bosses' ${'b'.repeat(20)}`);
  assert.equal(slug, `${'a'.repeat(70)}-bosses'`);
  assert.ok(linkFor(slug).endsWith("-bosses%27"), linkFor(slug));
});

test('the address of a phrase shows that phrase', () => {
  const phrases = ['your crypto pitch', 'café crème', '🚀🌕', '👨‍👩‍👧‍👦 chat', '50% off?', 'a/b & "c"', 'これは何'];
  for (const phrase of phrases) assert.equal(phraseFromUrl(linkFor(phrase)), phrase);
  const long = at('very-'.repeat(2000));
  assert.equal(phraseFromUrl(linkFor(long)), long);
  assert.equal(linkFor(''), 'https://bahahaha.com/');
});

test('a link with a number names that laugh, and the same phrase', () => {
  const site = 'https://bahahaha.com';
  for (let n = 1; n <= 15; n += 1) {
    assert.equal(clipFromUrl(`${site}/${n}/at/your-crypto-pitch`), n, `${n}`);
    assert.equal(phraseFromUrl(`${site}/${n}/at/your-crypto-pitch`), 'your crypto pitch', `${n}`);
  }
  for (const path of ['/14/at/', '/14/at', '//14//at//', '/14/at/---', '/014/at/']) {
    assert.equal(clipFromUrl(`${site}${path}`), 14, path);
    assert.equal(phraseFromUrl(`${site}${path}`), '', path);
  }
  assert.equal(phraseFromUrl(`${site}/14/at/Your_Q3+Roadmap%3F`), 'Your Q3 Roadmap?');
  assert.equal(phraseFromUrl(`${site}/14/at/a/b`), 'a/b');
  assert.equal(phraseFromUrl(`${site}/14/at/x?at=y`), 'y', '?at= wins, as on /at/');
});

test('a bad number is no laugh, and the phrase still shows', () => {
  const site = 'https://bahahaha.com';
  const bad = ['0', '00', '16', '99', '-3', '1.5', '1e1', '+6', '0x6', '%36', 'abc', 'at6', '99999999999999999999'];
  for (const n of bad) {
    assert.equal(clipFromUrl(`${site}/${n}/at/your-crypto-pitch`), 0, n);
    assert.equal(phraseFromUrl(`${site}/${n}/at/your-crypto-pitch`), 'your crypto pitch', n);
    assert.equal(linkFor('your crypto pitch', clipFromUrl(`${site}/${n}/at/x`)), `${site}/at/your-crypto-pitch`, n);
  }
  // Only /<n>/at/ carries a number: not the plain link, and not other pages.
  for (const path of ['/at/14', '/at/14/x', '/14', '/14/', '/14/x', '/a/14/at/x', '/', '/docs/']) {
    assert.equal(clipFromUrl(`${site}${path}`), 0, path);
  }
  assert.equal(phraseFromUrl(`${site}/at/14/x`), '14/x');
  assert.equal(phraseFromUrl(`${site}/at/at/x`), 'at/x', 'a phrase may start with "at"');
  assert.equal(clipFromUrl(`${site}/at/at/x`), 0);
});

test('a link is built with the number of its laugh, and read back the same', () => {
  assert.equal(linkFor('your crypto pitch', 14), 'https://bahahaha.com/14/at/your-crypto-pitch');
  assert.equal(linkFor('your-crypto-pitch', 1), 'https://bahahaha.com/1/at/your-crypto-pitch');
  assert.equal(linkFor('', 14), 'https://bahahaha.com/14/at/');
  assert.equal(linkFor(''), 'https://bahahaha.com/');
  for (const n of [0, 16, -3, 1.5, NaN, undefined]) {
    assert.equal(linkFor('x', n), 'https://bahahaha.com/at/x', String(n));
    assert.equal(linkFor('', n), 'https://bahahaha.com/', String(n));
  }
  const phrases = ['your crypto pitch', 'café crème', '🚀🌕', '50% off?', 'a/b & "c"', ''];
  for (let n = 0; n <= 15; n += 1) {
    for (const phrase of phrases) {
      const link = linkFor(phrase, n);
      assert.equal(phraseFromUrl(link), phrase, link);
      assert.equal(clipFromUrl(link), n, link);
    }
  }
});

test('a picture’s address names its phrase by the same rules as a link', () => {
  const phrases = ['your crypto pitch', 'café crème', '🚀🌕', '50% off?', 'a/b & "c"', "Tom's “big” plan", 'cat.png'];
  for (const phrase of phrases) assert.equal(phraseFromPicture(pictureFor(phrase)), phrase);
  const long = at('very-'.repeat(2000));
  assert.equal(phraseFromPicture(pictureFor(long)), long);
  assert.equal(pictureFor('your crypto pitch'), 'https://bahahaha.com/og/your-crypto-pitch.png');
  assert.equal(pictureFor(''), 'https://bahahaha.com/og.png');
  // No one reads a picture's address, so every apostrophe in it goes as %27.
  assert.equal(pictureFor("Tom's pitch"), 'https://bahahaha.com/og/Tom%27s-pitch.png');
  assert.equal(pictureFor("the bosses'"), 'https://bahahaha.com/og/the-bosses%27.png');
  for (const path of ["Tom's-pitch", 'Tom%27s-pitch']) {
    assert.equal(phraseFromPicture(`https://bahahaha.com/og/${path}.png`), "Tom's pitch", path);
  }

  const picture = (path) => phraseFromPicture(`https://bahahaha.com/og/${path}`);
  for (const path of ['Your_Crypto+Pitch', '%E2%80%AEhctip', `${'a'.repeat(10000)}`, '100%-legit', '%3Cb%3E-%26-co']) {
    assert.equal(picture(`${path}.png`), at(path), path);
  }
  assert.equal(picture('your-crypto-pitch.png?at=something-else'), 'your crypto pitch');
  for (const path of ['---.png', '.png', 'your-crypto-pitch.jpg', 'your-crypto-pitch', '']) {
    assert.equal(picture(path), '', path);
  }
  assert.equal(phraseFromPicture('https://bahahaha.com/at/your-crypto-pitch.png'), '');
});

test('hostile addresses are read quickly', () => {
  const started = performance.now();
  for (const unit of ['/', '%', '%F0', '-', ' ', '<', '\u202e', 'a-', '%F0%9F%91%A8%E2%80%8D']) {
    at(unit.repeat(Math.floor(16000 / unit.length)));
  }
  assert.ok(performance.now() - started < 1000);
});
