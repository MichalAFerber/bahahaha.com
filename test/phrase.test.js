// The phrase rules that the browser and the Pages Function share.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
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
  assert.equal(slugify('To the moon 🚀!'), 'to-the-moon-🚀');
  assert.equal(slugify("Bob's “quick” question"), 'bobs-quick-question');
  for (const text of ['', '   ', '!!!', '-_-', '\u200d']) assert.equal(slugify(text), '', text);
});

test('the address of a phrase shows that phrase', () => {
  const phrases = ['your crypto pitch', 'café crème', '🚀🌕', '👨‍👩‍👧‍👦 chat', '50% off?', 'a/b & "c"', 'これは何'];
  for (const phrase of phrases) assert.equal(phraseFromUrl(linkFor(phrase)), phrase);
  const long = at('very-'.repeat(2000));
  assert.equal(phraseFromUrl(linkFor(long)), long);
  assert.equal(linkFor(''), 'https://bahahaha.com/');
});

test('a picture’s address names its phrase by the same rules as a link', () => {
  const phrases = ['your crypto pitch', 'café crème', '🚀🌕', '50% off?', 'a/b & "c"', "Tom's “big” plan", 'cat.png'];
  for (const phrase of phrases) assert.equal(phraseFromPicture(pictureFor(phrase)), phrase);
  const long = at('very-'.repeat(2000));
  assert.equal(phraseFromPicture(pictureFor(long)), long);
  assert.equal(pictureFor('your crypto pitch'), 'https://bahahaha.com/og/your-crypto-pitch.png');
  assert.equal(pictureFor(''), 'https://bahahaha.com/og.png');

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
