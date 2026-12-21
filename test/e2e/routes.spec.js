// What the server answers, with no browser and so no JavaScript, which is what a
// chat app sees when it draws a preview card.
import { readFileSync } from 'node:fs';
import { request as requests } from '@playwright/test';
import { initWasm, Resvg } from '@resvg/resvg-wasm';
import { painter } from '../../src/og/picture.js';
import { test, expect } from './fixtures.js';

const REPLY = '/at/your-crypto-pitch';
const OG_PNG = 'https://bahahaha.com/og.png';
const OG_ALT = 'A big red button that says HA, beside the words: Someone is laughing at this.';
const pngSize = (png) => [png.readUInt32BE(16), png.readUInt32BE(20)].join('x');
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

// Everything a card, a search engine, or a reader sees, except og:url and the
// canonical link, which name the link itself.
const CARD = [
  'description',
  'og:title',
  'og:description',
  'og:image',
  'og:image:alt',
  'og:image:width',
  'og:image:height',
  'twitter:title',
  'twitter:description',
  'twitter:image',
];
const card = (page) => ({
  status: page.status,
  title: page.title,
  h1: page.h1,
  robots: page.headers['x-robots-tag'],
  ...Object.fromEntries(CARD.map((name) => [name, page.meta(name)])),
});

test('a link with a number gets the same card as the link without it', async ({ request }) => {
  const phrases = ['your-crypto-pitch', 'Tom-%26-Jerry%27s-%22big%22-plan', 'to-the-moon-%F0%9F%9A%80'];
  for (const phrase of phrases) {
    const plain = await read(request, `/at/${phrase}`);
    expect(plain.meta('og:url'), phrase).toMatch(/^https:\/\/bahahaha\.com\/at\/./);
    for (const n of [1, 6, 14, 15]) {
      const path = `/${n}/at/${phrase}`;
      const numbered = await read(request, path);
      expect(card(numbered), path).toEqual(card(plain));
      const own = plain.meta('og:url').replace('https://bahahaha.com/at/', `https://bahahaha.com/${n}/at/`);
      expect(numbered.meta('og:url'), path).toBe(own);
      expect(numbered.canonical, path).toBe(own);
    }
    expect(plain.canonical, phrase).toBe(plain.meta('og:url'));
  }
  const plain = await read(request, REPLY);
  expect(card(plain).robots).toBe('noindex');
  expect(plain.canonical).toBe('https://bahahaha.com/at/your-crypto-pitch');
  expect(plain.h1).toBe('Someone is laughing at your crypto pitch.');
});

test('a link with a number and no phrase is the plain page, with its number', async ({ request }) => {
  const plain = await read(request, '/at/');
  for (const path of ['/14/at/', '/14/at', '/14/at/---']) {
    const numbered = await read(request, path);
    expect(card(numbered), path).toEqual(card(plain));
    expect(numbered.h1, path).toBe('Someone is laughing at this.');
    expect(numbered.meta('og:url'), path).toBe('https://bahahaha.com/14/at/');
    expect(numbered.canonical, path).toBe('https://bahahaha.com/14/at/');
  }
});

test('a bad number is the plain link, never an error', async ({ request, baseURL }) => {
  const plain = await read(request, REPLY);
  // Addresses go out exactly as written. The request fixture would repair some.
  const raw = async (path) => {
    const response = await fetch(`${baseURL}${path}`);
    const html = await response.text();
    return { status: response.status, ogUrl: html.match(/property="og:url" content="([^"]*)"/)?.[1] };
  };
  for (const n of ['0', '00', '16', '99', '-3', '1.5', '1e1', 'abc', '%36', '99999999999999999999']) {
    const path = `/${n}/at/your-crypto-pitch`;
    const page = await read(request, path);
    expect(card(page), path).toEqual(card(plain));
    expect(page.meta('og:url'), path).toBe('https://bahahaha.com/at/your-crypto-pitch');
    expect(page.canonical, path).toBe('https://bahahaha.com/at/your-crypto-pitch');
    expect(await raw(path), path).toEqual({ status: 200, ogUrl: 'https://bahahaha.com/at/your-crypto-pitch' });
  }
  for (const path of ['/16/at/', '/0/at']) {
    const page = await read(request, path);
    expect(page.status, path).toBe(200);
    expect(page.meta('og:url'), path).toBe('https://bahahaha.com/');
  }
});

test('a reply link’s preview picture is drawn with its line', async ({ request }) => {
  const links = {
    [REPLY]: ['https://bahahaha.com/og/your-crypto-pitch.png', 'your crypto pitch.'],
    '/at/Tom-%26-Jerry%27s-%22big%22-plan': [
      'https://bahahaha.com/og/Tom-%26-Jerry%27s-%22big%22-plan.png',
      'Tom & Jerry\'s "big" plan.',
    ],
    '/at/caf%C3%A9-cr%C3%A8me': ['https://bahahaha.com/og/caf%C3%A9-cr%C3%A8me.png', 'café crème.'],
  };
  for (const [path, [picture, line]] of Object.entries(links)) {
    const page = await read(request, path);
    expect(page.meta('og:image'), path).toBe(picture);
    expect(page.meta('twitter:image'), path).toBe(picture);
    expect(page.meta('og:image:alt'), path).toBe(
      `A big red button that says HA, beside the words: Someone is laughing at ${line}`,
    );
    expect(page.meta('og:image:width'), path).toBe('1200');
    expect(page.meta('og:image:height'), path).toBe('630');
  }
  // The font has no emoji, so that line keeps the plain picture.
  for (const path of ['/at/to-the-moon-%F0%9F%9A%80', '/at', '/at/---']) {
    const page = await read(request, path);
    expect(page.meta('og:image'), path).toBe(OG_PNG);
    expect(page.meta('twitter:image'), path).toBe(OG_PNG);
    expect(page.meta('og:image:alt'), path).toBe(OG_ALT);
  }
});

test('a preview picture is a 1200x630 PNG that never changes', async ({ request }) => {
  const plain = await (await request.get('/og.png')).body();
  const pictures = [
    '/og/your-crypto-pitch.png',
    '/og/us-congress.png',
    "/og/Tom-%26-Jerry's-%22big%22-plan.png",
    '/og/caf%C3%A9-cr%C3%A8me.png',
    `/og/${'synergy-'.repeat(20)}.png`,
  ];
  for (const path of pictures) {
    const response = await request.get(path);
    const png = await response.body();
    expect(response.status(), path).toBe(200);
    expect(response.headers()['content-type'], path).toBe('image/png');
    expect(response.headers()['cache-control'], path).toBe('public, max-age=31536000, immutable');
    expect(response.headers()['x-content-type-options'], path).toBe('nosniff');
    expect(response.headers()['content-security-policy'], path).toBeTruthy();
    expect(response.headers()['x-robots-tag'], path).toBe('noindex');
    expect(pngSize(png), path).toBe('1200x630');
    expect(png.equals(plain), path).toBe(false);
    // Drawn again or kept, it is the same picture.
    expect((await (await request.get(path)).body()).equals(png), path).toBe(true);
  }
});

test('a picture that cannot be drawn is og.png, never an error', async ({ request }) => {
  const plain = await (await request.get('/og.png')).body();
  for (const path of ['/og/to-the-moon-%F0%9F%9A%80.png', '/og/---.png', '/og/your-crypto-pitch.jpg', '/og/']) {
    const response = await request.get(path);
    expect(response.status(), path).toBe(200);
    expect(response.headers()['content-type'], path).toBe('image/png');
    expect(response.headers()['cache-control'], path).toBe('public, max-age=300');
    expect((await response.body()).equals(plain), path).toBe(true);
  }
});

test('a preview picture answers GET and HEAD only', async ({ request }) => {
  const head = await request.head('/og/your-crypto-pitch.png');
  expect(head.status()).toBe(200);
  expect(head.headers()['content-type']).toBe('image/png');
  expect(await head.text()).toBe('');
  for (const method of ['POST', 'PUT', 'DELETE']) {
    const response = await request.fetch('/og/your-crypto-pitch.png', { method });
    expect(response.status(), method).toBe(405);
    expect(response.headers().allow, method).toBe('GET, HEAD');
  }
});

test('a reply link stays out of search, and its canonical link is its own address', async ({ request }) => {
  const page = await read(request, REPLY);
  expect(page.headers['x-robots-tag']).toBe('noindex');
  expect(page.canonical).toBe('https://bahahaha.com/at/your-crypto-pitch');
  expect(page.canonical).toBe(page.meta('og:url'));
  const home = await read(request, '/');
  expect(home.headers['x-robots-tag']).toBeUndefined();
  expect(home.canonical).toBe('https://bahahaha.com/');
});

test('a link keeps its capitals and apostrophes, on the page and in its card', async ({ request }) => {
  const links = {
    "/at/Tom's-pitch": ["https://bahahaha.com/at/Tom's-pitch", "Tom's pitch"],
    '/at/Tom%27s-pitch': ["https://bahahaha.com/at/Tom's-pitch", "Tom's pitch"],
    "/14/at/Tom's-pitch": ["https://bahahaha.com/14/at/Tom's-pitch", "Tom's pitch"],
    '/at/US-Congress': ['https://bahahaha.com/at/US-Congress', 'US Congress'],
    "/at/the-bosses'": ['https://bahahaha.com/at/the-bosses%27', "the bosses'"],
    '/14/at/the-bosses%27': ['https://bahahaha.com/14/at/the-bosses%27', "the bosses'"],
  };
  for (const [path, [link, phrase]] of Object.entries(links)) {
    const page = await read(request, path);
    const headline = `Someone is laughing at ${phrase}.`;
    expect(page.status, path).toBe(200);
    expect(page.headers['x-robots-tag'], path).toBe('noindex');
    expect(page.h1, path).toBe(headline);
    expect(page.title, path).toBe(`bahahaha.com — ${headline}`);
    expect(page.meta('og:title'), path).toBe(headline);
    expect(page.meta('og:image:alt'), path).toBe(`A big red button that says HA, beside the words: ${headline}`);
    expect(page.meta('og:url'), path).toBe(link);
    expect(page.canonical, path).toBe(link);
  }

  // One picture, however its address is written, and it is the line drawn here.
  const picture = 'https://bahahaha.com/og/Tom%27s-pitch.png';
  expect((await read(request, "/at/Tom's-pitch")).meta('og:image')).toBe(picture);
  expect((await read(request, "/at/Tom's-pitch")).meta('twitter:image')).toBe(picture);
  const served = await (await request.get('/og/Tom%27s-pitch.png')).body();
  expect(served.equals(await (await request.get("/og/Tom's-pitch.png")).body())).toBe(true);
  const file = (path) => new Uint8Array(readFileSync(new URL(path, import.meta.url)));
  const { draw } = painter({
    Resvg,
    initWasm,
    wasm: file('../../node_modules/@resvg/resvg-wasm/index_bg.wasm'),
    font: file('../../src/og/JetBrainsMono-ExtraBold.ttf.bin'),
    backdrop: file('../../src/og/backdrop.png.bin'),
  });
  expect(served.equals(Buffer.from(await draw("Someone is laughing at Tom's pitch.")))).toBe(true);
  expect(served.equals(Buffer.from(await draw('Someone is laughing at Toms pitch.')))).toBe(false);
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
  for (const path of [REPLY, '/at', '/at/', '/at/%3Cscript%3E', '/14/at/your-crypto-pitch', '/16/at/x', '/14/at/']) {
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
  for (const link of [REPLY, '/14/at/your-crypto-pitch']) {
    const head = await request.head(link);
    expect(head.status(), link).toBe(200);
    expect(head.headers()['x-robots-tag'], link).toBe('noindex');
    expect(await head.text(), link).toBe('');
    for (const method of ['POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS']) {
      const response = await request.fetch(link, { method });
      expect(response.status(), `${method} ${link}`).toBe(405);
      expect(response.headers().allow, `${method} ${link}`).toBe('GET, HEAD');
      expect(response.headers()['content-security-policy'], `${method} ${link}`).toBeTruthy();
    }
  }
});

test('unknown addresses are a real 404', async ({ request }) => {
  // A number alone is no link: a laugh with no phrase is /<n>/at/ (docs.astro).
  for (const path of ['/nope', '/nope/deeper', '/atlas', '/README.md', '/package.json', '/14', '/14/', '/a/b/at/x']) {
    const page = await read(request, path);
    expect(page.status, path).toBe(404);
    expect(page.h1, path).toBe('Nobody is laughing at this.');
    expect(page.canonical, path).toBeNull();
    expect(page.html, path).toContain('<meta name="robots" content="noindex"');
  }
});

test('every page has its own title, description, and canonical address', async ({ request }) => {
  const seen = new Set();
  for (const path of ['/', '/docs/', '/laughs/', '/privacy/', '/terms/']) {
    const page = await read(request, path);
    expect(page.status, path).toBe(200);
    expect(page.canonical, path).toBe(`https://bahahaha.com${path}`);
    expect(page.meta('og:url'), path).toBe(page.canonical);
    expect(page.meta('og:image'), path).toBe(OG_PNG);
    expect(page.meta('twitter:image'), path).toBe(OG_PNG);
    expect(page.meta('og:image:alt'), path).toBe(OG_ALT);
    expect(page.meta('twitter:card'), path).toBe('summary_large_image');
    seen.add(page.title).add(page.meta('description'));
  }
  expect(seen.size).toBe(10);
  const missing = await read(request, '/nope');
  expect(missing.meta('og:image')).toBe(OG_PNG);
  expect(missing.meta('twitter:image')).toBe(OG_PNG);
});

test('the laughs page is a page of its own, open to search and in the sitemap', async ({ request }) => {
  const page = await read(request, '/laughs/');
  const title = 'Laughs — bahahaha.com';
  const description =
    'All fifteen recorded laughs, in three sets, each with a play button and the number that puts it in a reply link.';
  expect(page.status).toBe(200);
  expect(page.title).toBe(title);
  expect(page.h1).toBe('Every laugh, by number.');
  expect(page.canonical).toBe('https://bahahaha.com/laughs/');
  expect(page.headers['x-robots-tag']).toBeUndefined();
  expect(page.html).not.toContain('name="robots"');
  const tags = [
    'description',
    'og:type',
    'og:site_name',
    'og:title',
    'og:description',
    'og:url',
    'og:image',
    'og:image:width',
    'og:image:height',
    'og:image:alt',
    'twitter:card',
    'twitter:title',
    'twitter:description',
    'twitter:image',
    'twitter:creator',
  ];
  expect(Object.fromEntries(tags.map((name) => [name, page.meta(name)]))).toEqual({
    description,
    'og:type': 'website',
    'og:site_name': 'bahahaha.com',
    'og:title': title,
    'og:description': description,
    'og:url': 'https://bahahaha.com/laughs/',
    'og:image': OG_PNG,
    'og:image:width': '1200',
    'og:image:height': '630',
    'og:image:alt': OG_ALT,
    'twitter:card': 'summary_large_image',
    'twitter:title': title,
    'twitter:description': description,
    'twitter:image': OG_PNG,
    'twitter:creator': '@michalaferber',
  });
  const sitemap = await (await request.get('/sitemap-0.xml')).text();
  expect(sitemap).toContain('<loc>https://bahahaha.com/laughs/</loc>');
});

test('the footer credit is served exactly', async ({ request }) => {
  for (const path of ['/', REPLY, '/docs/', '/laughs/', '/nope']) {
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
    ['', 'docs/', 'laughs/', 'privacy/', 'terms/'].map((path) => `https://bahahaha.com/${path}`),
  );
  expect(sitemap.match(/<lastmod>/g)).toHaveLength(5);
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

test('a fault in the Function still serves a picture', async ({ request }, { config }) => {
  const broken = await requests.newContext({ baseURL: config.metadata.brokenSite });
  const plain = await (await broken.get('/og.png')).body();
  const served = await broken.get('/og/your-crypto-pitch.png');
  expect(served.status()).toBe(200);
  expect(served.headers()['content-type']).toBe('image/png');
  expect(served.headers()['cache-control']).toBe('public, max-age=300');
  expect((await served.body()).equals(plain), 'the Function drew nothing').toBe(true);
  expect(plain.equals(await (await request.get('/og.png')).body())).toBe(true);
  await broken.dispose();
});
