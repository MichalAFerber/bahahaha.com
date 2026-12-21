// Draws the preview picture of a reply link: /og/<phrase>.png shows "Someone is
// laughing at <phrase>." on the og.png card. functions/at/[[path]].js points the
// link's og:image and twitter:image here. src/og/picture.js has the rules, including
// what happens when a picture cannot be drawn.
import { finish } from '../../src/function-response.js';
import { answerPicture } from '../../src/og/picture.js';
import { canDraw, draw } from '../../src/og/worker.js';

export async function onRequest(context) {
  const { request, env } = context;
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    const headers = { Allow: 'GET, HEAD', 'Content-Type': 'text/plain; charset=utf-8' };
    return finish('Method not allowed\n', { status: 405, headers });
  }

  const picture = await answerPicture(request, {
    canDraw,
    draw,
    plain: () => env.ASSETS.fetch(new URL('/og.png', request.url)),
    cache: caches.default,
    later: (promise) => context.waitUntil(promise),
  });
  return finish(request.method === 'HEAD' ? null : picture.body, picture);
}
