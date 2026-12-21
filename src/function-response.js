// The site's security headers on a Function's response. Pages does not apply
// public/_headers to a Function's response (DS §12), so each Function sends the same
// set from the module that scripts/generate-site-headers.mjs builds out of that file.
import { REMOVED_HEADERS, SITE_HEADERS } from './generated/site-headers.js';

export function finish(body, response) {
  const reply = new Response(body, response);
  for (const [name, value] of Object.entries(SITE_HEADERS)) reply.headers.set(name, value);
  for (const name of REMOVED_HEADERS) reply.headers.delete(name);
  reply.headers.set('X-Robots-Tag', 'noindex');
  // These describe the file as it was stored, not this reply.
  reply.headers.delete('ETag');
  reply.headers.delete('Content-Length');
  return reply;
}
