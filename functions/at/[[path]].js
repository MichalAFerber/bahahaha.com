// Writes the phrase into a reply link before it is served, so the preview card in
// a chat app says who is being laughed at. Chat apps read the HTML and run no
// JavaScript, so the browser code alone leaves every card with the generic line.
// The card's picture points at functions/og/[[path]].js, which draws the same line,
// because X shows the picture and not the title.
//
// functions/[n]/at/[[path]].js serves /<n>/at/<phrase> with this same code. The
// number only picks the laugh, so such a link gets the same card as /at/<phrase>, and
// only og:url keeps the number, when it is the number of a laugh.
//
// It only edits the static home page. If that edit fails, the visitor still gets
// the page, and the browser code writes the headline from the same phrase module.
// Phrases are never stored or logged.
import {
  clipFromUrl,
  headlineFor,
  linkFor,
  phraseFromUrl,
  pictureFor,
  titleFor,
} from '../../src/features/phrase.js';
import { finish } from '../../src/function-response.js';
import { altFor } from '../../src/og/card.js';
import { canDraw } from '../../src/og/worker.js';

const REPLY_DESCRIPTION = 'Press the big red button to hear how hard.';

// setAttribute escapes quotes but not "&", so "&lt;" in a phrase would read as "<".
const content = (value) => ({
  element: (element) => element.setAttribute('content', value.replaceAll('&', '&amp;')),
});
const text = (value) => ({
  element: (element) => element.setInnerContent(value),
});

function writeLink(page, phrase, clip) {
  const rewriter = new HTMLRewriter().on('meta[property="og:url"]', content(linkFor(phrase, clip)));
  // With no phrase, the page keeps its own lines, as plain /at/ does.
  if (!phrase) return rewriter.transform(page);

  const headline = headlineFor(phrase);
  rewriter
    .on('head > title', text(titleFor(phrase)))
    .on('meta[name="description"]', content(REPLY_DESCRIPTION))
    .on('meta[property="og:title"]', content(headline))
    .on('meta[property="og:description"]', content(REPLY_DESCRIPTION))
    .on('meta[name="twitter:title"]', content(headline))
    .on('meta[name="twitter:description"]', content(REPLY_DESCRIPTION))
    .on('h1#headline', text(headline));
  // A line the font cannot draw, such as one with an emoji, keeps og.png.
  if (canDraw(headline)) {
    rewriter
      .on('meta[property="og:image"]', content(pictureFor(phrase)))
      .on('meta[property="og:image:alt"]', content(altFor(headline)))
      .on('meta[name="twitter:image"]', content(pictureFor(phrase)));
  }
  return rewriter.transform(page);
}

export async function onRequest({ request, env }) {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    const headers = { Allow: 'GET, HEAD', 'Content-Type': 'text/plain; charset=utf-8' };
    return finish('Method not allowed\n', { status: 405, headers });
  }

  const page = await env.ASSETS.fetch(new URL('/', request.url));
  let reply = page;
  try {
    const phrase = phraseFromUrl(request.url);
    const clip = clipFromUrl(request.url);
    if (phrase || clip) reply = writeLink(page, phrase, clip);
  } catch {
    console.error('Reply link: could not write the phrase, so the static page was served.');
  }
  return finish(request.method === 'HEAD' ? null : reply.body, reply);
}
