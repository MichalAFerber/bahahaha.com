// The recorded laughs: every file has a known source and license, every clip has its
// file, and the numbers a reply link will carry never change.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { CLIPS, SETS, TIERS } from '../src/features/laugh-clips.js';

const SOUNDS = new URL('../public/sounds/', import.meta.url);
const LICENSES = 'LICENSES.md';
// Licenses that need no fee and allow commercial use. Widen this on purpose, never in passing.
const ALLOWED = ['CC0 1.0'];
// Each set is a candidate for the one button, so it has to stay light to download.
const SET_BUDGET = 400 * 1024;

// Every number given out so far, with its name. Append to this; never edit a line.
const GIVEN = {
  1: 'chuckle',
  2: 'laugh',
  3: 'hearty-laugh',
  4: 'laughing-fit',
  5: 'hysterics',
  6: 'audience-titter',
  7: 'dad-joke-groan',
  8: 'sitcom-laugh',
  9: 'comedy-club',
  10: 'audience-roar',
  11: 'clown-horn',
  12: 'rimshot',
  13: 'slide-whistle',
  14: 'sad-trombone',
  15: 'laugh-applause',
};

/** The table rows of LICENSES.md, keyed by the file each one names. */
function licenseRows(text) {
  const rows = new Map();
  for (const line of text.split('\n')) {
    const cells = line.split('|').slice(1, -1).map((cell) => cell.trim());
    const file = cells[0]?.match(/^`([^`]+)`$/)?.[1];
    if (file) rows.set(file, cells);
  }
  return rows;
}

/** Problems with the license list, for the files in a folder listing. */
function licenseProblems(files, text) {
  const rows = licenseRows(text);
  const problems = [];
  for (const file of files.filter((name) => name !== LICENSES)) {
    const cells = rows.get(file);
    if (!cells) {
      problems.push(`${file}: no row in ${LICENSES}`);
      continue;
    }
    const [, source, author, license, cut] = cells;
    if (!/\]\(https:\/\/freesound\.org\/people\/[^/]+\/sounds\/\d+\/\)/.test(source ?? '')) {
      problems.push(`${file}: the source is not a link to one Freesound sound`);
    }
    if (!author) problems.push(`${file}: no author`);
    if (!ALLOWED.includes(license)) problems.push(`${file}: license "${license}" is not one of ${ALLOWED}`);
    if (!cut) problems.push(`${file}: no note of how it was cut`);
  }
  for (const file of rows.keys()) {
    if (!files.includes(file)) problems.push(`${file}: listed in ${LICENSES}, but there is no such file`);
  }
  return problems;
}

const files = readdirSync(SOUNDS);
const fileOf = (clip) => clip.file.replace(/^\/sounds\//, '');
const licenses = readFileSync(new URL(LICENSES, SOUNDS), 'utf8');

test('every file in public/sounds has a source, an author, and an allowed license', () => {
  assert.ok(files.length > 1, 'the folder has sounds in it');
  assert.deepEqual(licenseProblems(files, licenses), []);
});

test('the license check catches a file with no row, and a row with a bad license', () => {
  assert.deepEqual(licenseProblems([...files, 'stray.mp3'], licenses), [
    `stray.mp3: no row in ${LICENSES}`,
  ]);
  const bad = licenses.replace('| hsmith1986 | CC0 1.0 |', '| hsmith1986 | Personal use only |');
  assert.deepEqual(licenseProblems(files, bad), [
    `chuckle.mp3: license "Personal use only" is not one of CC0 1.0`,
  ]);
});

test('every clip names a file that is there, and every sound file is a clip', () => {
  const named = CLIPS.map(fileOf);
  for (const file of named) assert.ok(files.includes(file), `${file} is in public/sounds`);
  assert.deepEqual(
    files.filter((file) => file !== LICENSES).sort(),
    [...named].sort(),
    'no sound file is left over',
  );
});

test('each set has one clip per tier and fits its budget', () => {
  assert.equal(TIERS.length, 5);
  for (const set of SETS) {
    const clips = CLIPS.filter((clip) => clip.set === set.id);
    assert.deepEqual(
      clips.map((clip) => clip.tier),
      [1, 2, 3, 4, 5],
      set.id,
    );
    const bytes = clips.reduce((sum, clip) => sum + statSync(new URL(fileOf(clip), SOUNDS)).size, 0);
    assert.ok(bytes < SET_BUDGET, `${set.id} is ${bytes} bytes`);
  }
  assert.deepEqual(new Set(CLIPS.map((clip) => clip.set)), new Set(SETS.map((set) => set.id)));
});

test('numbers and names are permanent, unique, and safe in a link', () => {
  for (const [n, id] of Object.entries(GIVEN)) {
    assert.equal(CLIPS.find((clip) => clip.n === Number(n))?.id, id, `#${n} is still ${id}`);
  }
  const numbers = CLIPS.map((clip) => clip.n);
  assert.deepEqual(
    numbers,
    numbers.map((_, i) => i + 1),
    'numbered from 1, in order, with none skipped',
  );
  const ids = CLIPS.map((clip) => clip.id);
  assert.equal(new Set(ids).size, ids.length, 'no two clips share a name');
  for (const id of ids) assert.match(id, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
});
