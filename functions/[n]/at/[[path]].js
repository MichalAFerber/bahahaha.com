// /<n>/at/<phrase>: a reply link that plays laugh n on every press. It is the same
// page as /at/<phrase>, so the same code serves it. phrase.js reads the number out of
// the address, as the browser does, so a number that is not a laugh's (0, 16, -3,
// 1.5, or a word) gets the plain /at/ page, never an error.
export { onRequest } from '../../at/[[path]].js';
