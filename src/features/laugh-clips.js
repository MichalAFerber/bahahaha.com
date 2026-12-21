// Every recorded laugh the site has: the button's escalation (set B), the laugh picker,
// and the table on /docs/. Data only, so the browser, the Function, the build, and the
// tests can all read it.
//
// `n` is a clip's permanent number, and `id` its permanent short name (lowercase and
// URL-safe). A reply link carries the number, so this list is APPEND-ONLY: give a new
// clip the next number, and never reuse, renumber, or remove one once a link with it may
// have been shared. To retire a clip, keep its entry. test/sounds.test.js holds the
// numbers and names already given out to this.
//
// public/sounds/LICENSES.md says where each file came from, under what license, and how it
// was cut. The same test fails when a file there is missing from it.

export const SETS = [
  {
    id: 'real-laughs',
    letter: 'A',
    name: 'Real laughs',
    blurb: 'Recordings of people laughing, from one quiet chuckle to a room that has lost it.',
  },
  {
    id: 'laugh-track',
    letter: 'B',
    name: 'Laugh track',
    blurb: 'A sitcom studio audience that gets bigger and louder with each tier.',
  },
  {
    id: 'comedy-effects',
    letter: 'C',
    name: 'Comedy effects',
    blurb: 'A clown horn, a rimshot, a slide whistle, a sad trombone, and a laugh with applause.',
  },
];

// What each tier stands for, in every set.
export const TIERS = ['A chuckle', 'A laugh', 'A big laugh', 'Cracking up', 'Losing it'];

export const CLIPS = [
  { n: 1, id: 'chuckle', name: 'Chuckle', set: 'real-laughs', tier: 1 },
  { n: 2, id: 'laugh', name: 'Laugh', set: 'real-laughs', tier: 2 },
  { n: 3, id: 'hearty-laugh', name: 'Hearty laugh', set: 'real-laughs', tier: 3 },
  { n: 4, id: 'laughing-fit', name: 'Laughing fit', set: 'real-laughs', tier: 4 },
  { n: 5, id: 'hysterics', name: 'Hysterics', set: 'real-laughs', tier: 5 },
  { n: 6, id: 'audience-titter', name: 'Audience titter', set: 'laugh-track', tier: 1 },
  { n: 7, id: 'dad-joke-groan', name: 'Dad-joke groan', set: 'laugh-track', tier: 2 },
  { n: 8, id: 'sitcom-laugh', name: 'Sitcom laugh', set: 'laugh-track', tier: 3 },
  { n: 9, id: 'comedy-club', name: 'Comedy club', set: 'laugh-track', tier: 4 },
  { n: 10, id: 'audience-roar', name: 'Audience roar', set: 'laugh-track', tier: 5 },
  { n: 11, id: 'clown-horn', name: 'Clown horn', set: 'comedy-effects', tier: 1 },
  { n: 12, id: 'rimshot', name: 'Rimshot', set: 'comedy-effects', tier: 2 },
  { n: 13, id: 'slide-whistle', name: 'Slide whistle', set: 'comedy-effects', tier: 3 },
  { n: 14, id: 'sad-trombone', name: 'Sad trombone', set: 'comedy-effects', tier: 4 },
  { n: 15, id: 'laugh-applause', name: 'Laugh and applause', set: 'comedy-effects', tier: 5 },
].map((clip) => ({ ...clip, file: `/sounds/${clip.id}.mp3` }));
