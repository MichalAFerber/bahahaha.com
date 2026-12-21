// Answers /og/<phrase>.png with the preview picture of one reply link. The renderer,
// the font, and the cache come in as arguments, so test/og.test.js can run all of
// this in Node; src/og/worker.js supplies the real ones.
//
// A picture is drawn on request and never stored. It never changes either, so it is
// marked to be kept for a year, and Cloudflare's cache keeps it near the readers. If
// it cannot be drawn, the answer is og.png, never an error: chat apps keep a failed
// picture as long as a good one. Phrases are never stored or logged.
import { headlineFor, phraseFromPicture, pictureFor } from '../features/phrase.js';
import { BACKDROP, cardSvg, FONT_FAMILY } from './card.js';
import { codePoints } from './font.js';

export const FOREVER = 'public, max-age=31536000, immutable';
export const BRIEFLY = 'public, max-age=300';

/** Draws headlines with resvg, once its Wasm module has started. */
export function painter({ Resvg, initWasm, wasm, font, backdrop }) {
  let glyphs;
  let started;
  return {
    canDraw(text) {
      glyphs ??= codePoints(font);
      return [...text].every((character) => glyphs.has(character.codePointAt(0)));
    },
    async draw(headline) {
      started ??= initWasm(wasm).catch((error) => {
        started = undefined;
        throw error;
      });
      await started;
      const fonts = { fontBuffers: [font], loadSystemFonts: false, defaultFontFamily: FONT_FAMILY };
      const resvg = new Resvg(cardSvg(headline), { font: fonts });
      try {
        resvg.resolveImage(BACKDROP, backdrop);
        const image = resvg.render();
        try {
          return image.asPng();
        } finally {
          image.free();
        }
      } finally {
        resvg.free();
      }
    },
  };
}

/**
 * The picture for a request: from the cache, freshly drawn, or og.png from `plain()`.
 * `cache` is a Cache, and `later` keeps the Function alive while the cache is written.
 */
export async function answerPicture(request, { canDraw, draw, plain, cache, later }) {
  try {
    const phrase = phraseFromPicture(request.url);
    const headline = headlineFor(phrase);
    if (phrase && canDraw(headline)) {
      // One entry per phrase, however its address was written.
      const key = new URL(new URL(pictureFor(phrase)).pathname, request.url).href;
      const kept = await cache.match(key).catch(() => undefined);
      if (kept) return kept;
      const headers = { 'Content-Type': 'image/png', 'Cache-Control': FOREVER };
      const drawn = new Response(await draw(headline), { headers });
      later(cache.put(key, drawn.clone()).catch(() => {}));
      return drawn;
    }
  } catch {
    console.error('Preview picture: could not draw the phrase, so og.png was served.');
  }
  const fallback = await plain();
  const headers = { 'Content-Type': 'image/png', 'Cache-Control': BRIEFLY };
  return new Response(fallback.body, { status: fallback.status, headers });
}
