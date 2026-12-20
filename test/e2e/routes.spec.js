// What the server answers, with no browser and so no JavaScript, which is what a
// chat app sees when it draws a preview card.
import { request as requests } from '@playwright/test';
import { test, expect } from './fixtures.js';

const REPLY = '/at/your-crypto-pitch';
const decodeEntities = (text) =>
  text
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll('&#39;', "'")
    .replaceAll('&amp;', '&');

/** The parts of a page that a preview card, a search engine, or a reader sees. */
async function read(request, path) {
  const response = await request.get(path);
  const html = await response.text();
  const meta = (name) => {
    const tag = html.match(new RegExp(`<meta (?:name|property)="${name}" content="([^"]*)"`));
    return tag && decodeEntities(tag[1]);
  };
  const inside = (pattern) => {
    const match = html.match(pattern);
    return match && decodeEntities(match[1].trim());
  };
  return {
    status: response.status(),
    headers: response.headers(),
    html,
    meta,
    title: inside(/<title>([^<]*)<\/title>/),
    h1: inside(/<h1[^>]*>([^<]*)<\/h1>/),
    canonical: inside(/<link rel="canonical" href="([^"]*)"/),
  };
}

test('a reply link answers 200 with its phrase in the preview card', async ({ request }) => {
  const page = await read(request, REPLY);
  const headline = 'Someone is laughing at your crypto pitch.';
  expect(page.status).toBe(200);
  expect(page.meta('og:title')).toBe(headline);
  expect(page.meta('twitter:title')).toBe(headline);
  expect(page.h1).toBe(headline);
  expect(page.title).toBe(`bahahaha.com — ${headline}`);
  expect(page.meta('og:url')).toBe('https://bahahaha.com/at/your-crypto-pitch');
  const description = 'Press the big red button to hear how hard.';
  for (const name of ['description', 'og:description', 'twitter:description']) {
    expect(page.meta(name), name).toBe(description);
  }
});

test('a reply link stays out of search, and points at the home page', async ({ request }) => {
  const page = await read(request, REPLY);
  expect(page.headers['x-robots-tag']).toBe('noindex');
  expect(page.canonical).toBe('https://bahahaha.com/');
  expect((await read(request, '/')).headers['x-robots-tag']).toBeUndefined();
});

test('a reply link sends the same headers as the home page', async ({ request }) => {
  const perRequest = ['date', 'connection', 'keep-alive', 'transfer-encoding', 'content-length'];
  const comparable = ({ headers }) => {
    const rest = { ...headers };
    for (const name of [...perRequest, 'etag', 'x-robots-tag']) delete rest[name];
    return rest;
  };
  const home = comparable(await read(request, '/'));
  expect(Object.keys(home)).toEqual(
    expect.arrayContaining([
      'content-security-policy',
      'cross-origin-opener-policy',
      'cross-origin-resource-policy',
      'permissions-policy',
      'referrer-policy',
      'x-content-type-options',
      'x-frame-options',
    ]),
  );
  expect(home).not.toHaveProperty('access-control-allow-origin');
  expect(home['content-security-policy']).not.toContain('unsafe-eval');
  for (const path of [REPLY, '/at', '/at/', '/at/%3Cscript%3E']) {
    const reply = await read(request, path);
    expect(comparable(reply), path).toEqual(home);
    // The home page's tag would mark every phrase as the same page.
    expect(reply.headers.etag, path).toBeUndefined();
  }
});

test('/at with no phrase shows the plain headline', async ({ request }) => {
  for (const path of ['/at', '/at/', '/at/---', '/at/%20']) {
    const page = await read(request, path);
    expect(page.status, path).toBe(200);
    expect(page.h1, path).toBe('Someone is laughing at this.');
    expect(page.meta('og:title'), path).toBe('Someone is laughing at this.');
    expect(page.meta('og:url'), path).toBe('https://bahahaha.com/');
  }
});

test('markup in a phrase stays text', async ({ request }) => {
  const home = await read(request, '/');
  const count = (html, tag) => html.split(tag).length;
  for (const phrase of ['"><script>alert(1)</script>', '"><img src=x onerror=alert(1)>', "' onx='1", '&lt;b&gt;']) {
    const page = await read(request, `/at/${encodeURIComponent(phrase)}`);
    const shown = `Someone is laughing at ${phrase.replace(/[<>]/g, '')}.`;
    expect(page.status, phrase).toBe(200);
    expect(page.h1, phrase).toBe(shown);
    expect(page.meta('og:title'), phrase).toBe(shown);
    for (const tag of ['<script', '<img', '<meta']) {
      expect(count(page.html, tag), `${tag} for ${phrase}`).toBe(count(home.html, tag));
    }
  }
});

test('long and malformed links get a tidy headline, never an error', async ({ baseURL }) => {
  // Addresses go out exactly as written. The request fixture would repair some.
  const raw = (path) => fetch(`${baseURL}${path}`);
  const links = {
    '/at/%': '%',
    '/at/%ZZ': '%ZZ',
    '/at/100%-legit': '100% legit',
    '/at/ok%E2%82': 'ok',
    '/at/%00%07ha%1B': 'ha',
    '/at/%E2%80%AEhctip%E2%80%AC': 'hctip',
    '/at/%E2%81%A7ha%E2%81%A9': 'ha',
    [`/at/${'a'.repeat(10000)}`]: `${'a'.repeat(87)}…`,
    [`/at/${'ha-'.repeat(3400)}`]: `${'ha '.repeat(29).trim()}…`,
  };
  for (const [path, phrase] of Object.entries(links)) {
    const name = path.slice(0, 40);
    const response = await raw(path);
    const html = await response.text();
    expect(response.status, name).toBe(200);
    const ending = phrase.endsWith('…') ? '' : '.';
    const title = decodeEntities(html.match(/property="og:title" content="([^"]*)"/)[1]);
    expect(title, name).toBe(`Someone is laughing at ${phrase}${ending}`);
  }
});

test('a reply link answers GET and HEAD only', async ({ request }) => {
  const head = await request.head(REPLY);
  expect(head.status()).toBe(200);
  expect(head.headers()['x-robots-tag']).toBe('noindex');
  expect(await head.text()).toBe('');
  for (const method of ['POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS']) {
    const response = await request.fetch(REPLY, { method });
    expect(response.status(), method).toBe(405);
    expect(response.headers().allow, method).toBe('GET, HEAD');
    expect(response.headers()['content-security-policy'], method).toBeTruthy();
  }
});

test('unknown addresses are a real 404', async ({ request }) => {
  for (const path of ['/nope', '/nope/deeper', '/atlas', '/README.md', '/package.json']) {
    const page = await read(request, path);
    expect(page.status, path).toBe(404);
    expect(page.h1, path).toBe('Nobody is laughing at this.');
    expect(page.canonical, path).toBeNull();
    expect(page.html, path).toContain('<meta name="robots" content="noindex"');
  }
});

test('every page has its own title, description, and canonical address', async ({ request }) => {
  const seen = new Set();
  for (const path of ['/', '/docs/', '/privacy/', '/terms/']) {
    const page = await read(request, path);
    expect(page.status, path).toBe(200);
    expect(page.canonical, path).toBe(`https://bahahaha.com${path}`);
    expect(page.meta('og:url'), path).toBe(page.canonical);
    expect(page.meta('og:image'), path).toBe('https://bahahaha.com/og.png');
    expect(page.meta('twitter:card'), path).toBe('summary_large_image');
    seen.add(page.title).add(page.meta('description'));
  }
  expect(seen.size).toBe(8);
});

test('the footer credit is served exactly', async ({ request }) => {
  for (const path of ['/', REPLY, '/docs/', '/nope']) {
    const { html } = await read(request, path);
    const credit = html.match(/<p class="credit[^>]*>([\s\S]*?)<\/p>/)[1];
    expect(credit, path).toBe(
      `© ${new Date().getFullYear()} | Created with ❤️ by ` +
        '<a href="https://michalferber.dev/" target="_blank" rel="noopener">Michal Ferber</a>, aka ' +
        '<a href="https://techguywithabeard.com/" target="_blank" rel="noopener">TechGuyWithABeard</a>.',
    );
  }
});

test('the files for robots and people are served correctly', async ({ request }) => {
  const get = async (path) => {
    const response = await request.get(path);
    expect(response.status(), path).toBe(200);
    return { type: response.headers()['content-type'], body: await response.text() };
  };
  expect((await get('/robots.txt')).body).toContain('Sitemap: https://bahahaha.com/sitemap-index.xml');
  expect((await get('/sitemap-index.xml')).body).toContain('https://bahahaha.com/sitemap-0.xml');
  expect((await get('/llms.txt')).body).toMatch(/^# bahahaha\.com/);
  await get('/ads.txt');

  const sitemap = (await get('/sitemap-0.xml')).body;
  expect([...sitemap.matchAll(/<loc>([^<]*)<\/loc>/g)].map(([, loc]) => loc)).toEqual(
    ['', 'docs/', 'privacy/', 'terms/'].map((path) => `https://bahahaha.com/${path}`),
  );
  expect(sitemap.match(/<lastmod>/g)).toHaveLength(4);
  expect(sitemap).not.toMatch(/changefreq|priority/);

  const security = await get('/.well-known/security.txt');
  expect(security.type).toBe('text/plain; charset=utf-8');
  const expires = new Date(security.body.match(/^Expires: (.*)$/m)[1]);
  const days = (expires - Date.now()) / 86_400_000;
  expect(days, 'days until security.txt expires').toBeGreaterThan(0);
  expect(days).toBeLessThan(365);
});

test('the icons and the preview picture are the sizes they claim', async ({ request }) => {
  const size = (png) => [png.readUInt32BE(16), png.readUInt32BE(20)];
  const manifest = await (await request.get('/site.webmanifest')).json();
  const files = { '/og.png': '1200x630', '/apple-touch-icon.png': '180x180' };
  for (const icon of manifest.icons) files[icon.src] = icon.sizes;
  expect(Object.keys(files)).toHaveLength(5);
  for (const [path, expected] of Object.entries(files)) {
    const response = await request.get(path);
    expect(response.status(), path).toBe(200);
    expect(size(await response.body()).join('x'), path).toBe(expected);
  }
  for (const path of ['/favicon.ico', '/favicon.svg']) {
    expect((await request.get(path)).status(), path).toBe(200);
  }
});

test('a fault in the Function still serves the page', async ({ page }, { config }) => {
  const { brokenSite } = config.metadata;
  const request = await requests.newContext({ baseURL: brokenSite });
  const served = await read(request, REPLY);
  expect(served.status).toBe(200);
  expect(served.h1, 'the Function wrote nothing').toBe('Someone is laughing at this.');
  expect(served.headers['x-robots-tag']).toBe('noindex');
  expect(served.headers['content-security-policy']).toBeTruthy();
  await request.dispose();

  await page.goto(`${brokenSite}${REPLY}`);
  await expect(page.locator('#headline')).toHaveText('Someone is laughing at your crypto pitch.');
});
