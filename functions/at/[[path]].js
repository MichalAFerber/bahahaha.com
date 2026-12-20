// Writes the phrase into a reply link before it is served, so the preview card in
// a chat app says who is being laughed at. Chat apps read the HTML and run no
// JavaScript, so the browser code alone leaves every card with the generic line.
//
// It only edits the static home page. If that edit fails, the visitor still gets
// the page, and the browser code writes the headline from the same phrase module.
// Phrases are never stored or logged.
import { headlineFor, linkFor, phraseFromUrl, titleFor } from '../../src/features/phrase.js';
import { REMOVED_HEADERS, SITE_HEADERS } from '../../src/generated/site-headers.js';

const REPLY_DESCRIPTION = 'Press the big red button to hear how hard.';

// setAttribute escapes quotes but not "&", so "&lt;" in a phrase would read as "<".
const content = (value) => ({
  element: (element) => element.setAttribute('content', value.replaceAll('&', '&amp;')),
});
const text = (value) => ({
  element: (element) => element.setInnerContent(value),
});

function writePhrase(page, phrase) {
  const headline = headlineFor(phrase);
  return new HTMLRewriter()
    .on('head > title', text(titleFor(phrase)))
    .on('meta[name="description"]', content(REPLY_DESCRIPTION))
    .on('meta[property="og:title"]', content(headline))
    .on('meta[property="og:description"]', content(REPLY_DESCRIPTION))
    .on('meta[property="og:url"]', content(linkFor(phrase)))
    .on('meta[name="twitter:title"]', content(headline))
    .on('meta[name="twitter:description"]', content(REPLY_DESCRIPTION))
    .on('h1#headline', text(headline))
    .transform(page);
}

// Pages does not apply public/_headers to a Function's response (DS §12).
function finish(body, response) {
  const reply = new Response(body, response);
  for (const [name, value] of Object.entries(SITE_HEADERS)) reply.headers.set(name, value);
  for (const name of REMOVED_HEADERS) reply.headers.delete(name);
  reply.headers.set('X-Robots-Tag', 'noindex');
  // These describe the home page as it was stored, not this reply.
  reply.headers.delete('ETag');
  reply.headers.delete('Content-Length');
  return reply;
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
    if (phrase) reply = writePhrase(page, phrase);
  } catch {
    console.error('Reply link: could not write the phrase, so the static page was served.');
  }
  return finish(request.method === 'HEAD' ? null : reply.body, reply);
}
