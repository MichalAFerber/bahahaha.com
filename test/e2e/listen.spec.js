// The listen page: kept out of search and off every menu, silent until a tap, and every
// clip on it decodes and plays.
import { test, expect, recorded } from './fixtures.js';
import { CLIPS, SETS } from '../../src/features/laugh-clips.js';

const LISTEN = '/listen/';
const LINKED_PAGES = ['/', '/at/your-crypto-pitch', '/docs/', '/privacy/', '/terms/', '/nope'];

test.beforeEach(async ({ page }) => {
  // Recorders for the recordings, beside the fixture's for the synthesized laughs.
  await page.addInitScript(() => {
    window.clips = { started: [], stopped: 0 };
    const { start, stop } = AudioBufferSourceNode.prototype;
    AudioBufferSourceNode.prototype.start = function (...args) {
      // Today's laughs use short buffers of noise; a clip is a decoded file.
      if (this.buffer?.duration > 0.3) {
        window.clips.started.push(this.buffer.duration);
        window.clips.audio = this.context;
      }
      return start.apply(this, args);
    };
    AudioBufferSourceNode.prototype.stop = function (...args) {
      if (this.buffer?.duration > 0.3) window.clips.stopped += 1;
      return stop.apply(this, args);
    };
    // Safari's switch for the silent mode; Chromium has none, so this stands in.
    Object.defineProperty(navigator, 'audioSession', { value: { type: 'auto' }, configurable: true });
  });
});

const clipsPlayed = (page) =>
  page.evaluate(() => ({ ...window.clips, audio: window.clips.audio?.state }));

/** Every request the page makes for a sound file, from now on. */
function soundRequests(page) {
  const seen = [];
  page.on('request', (request) => {
    if (new URL(request.url()).pathname.startsWith('/sounds/')) seen.push(request.url());
  });
  return seen;
}

test('the listen page stays out of search and is linked from nowhere', async ({ request }) => {
  const response = await request.get(LISTEN);
  expect(response.status()).toBe(200);
  const html = await response.text();
  expect(html).toContain('<meta name="robots" content="noindex"');
  expect(html).not.toContain('rel="canonical"');
  expect(html).not.toContain('property="og:url"');

  const sitemap = await (await request.get('/sitemap-0.xml')).text();
  expect(sitemap).toContain('<loc>https://bahahaha.com/</loc>'); // the check can see a page
  expect(sitemap).not.toContain('listen');

  for (const path of LINKED_PAGES) {
    const page = await (await request.get(path)).text();
    expect(page, path).toContain('class="site-footer'); // the menus are in what was read
    expect(page, path).not.toMatch(/href="[^"]*listen/);
  }
  expect(await (await request.get('/llms.txt')).text()).not.toContain('listen');
});

test('every clip file is served as audio', async ({ request }) => {
  expect(CLIPS).toHaveLength(15);
  for (const clip of CLIPS) {
    const response = await request.get(clip.file);
    expect(response.status(), clip.file).toBe(200);
    expect(response.headers()['content-type'], clip.file).toBe('audio/mpeg');
    expect((await response.body()).length, clip.file).toBeGreaterThan(5000);
  }
  expect((await request.get('/sounds/LICENSES.md')).status()).toBe(200);
});

test('nothing plays or downloads until a tap', async ({ page }) => {
  const fetched = soundRequests(page);
  await page.goto(LISTEN, { waitUntil: 'networkidle' });
  expect(fetched).toEqual([]);
  expect((await recorded(page)).sounds).toBe(0);
  expect((await clipsPlayed(page)).started).toEqual([]);
  expect(await page.evaluate(() => navigator.audioSession.type)).toBe('playback');
});

test('every clip decodes and plays on a tap, and each tier runs longer', async ({ page }) => {
  const fetched = soundRequests(page);
  await page.goto(LISTEN);
  for (const set of SETS) {
    const lengths = [];
    for (const clip of CLIPS.filter((c) => c.set === set.id)) {
      const before = (await clipsPlayed(page)).started.length;
      const button = page.locator(`button[data-clip="${clip.id}"]`);
      await expect(button).toContainText(`Tier ${clip.tier}: ${clip.name}`);
      await expect(button).toContainText(`#${clip.n}`);
      await button.click();
      await expect.poll(async () => (await clipsPlayed(page)).started.length, clip.id).toBe(before + 1);
      await expect(button).toHaveAttribute('data-playing', '');
      await expect(button.locator('xpath=ancestor::section').locator('.card-status')).toContainText(
        `Playing #${clip.n}`,
      );
      lengths.push((await clipsPlayed(page)).started.at(-1));
    }
    expect(lengths, set.id).toEqual([...lengths].sort((a, b) => a - b));
    expect(lengths[0], set.id).toBeGreaterThan(0.5);
  }
  expect((await clipsPlayed(page)).audio, 'the page policy lets a tap play sound').toBe('running');
  // Each tap after the first stopped the clip before it.
  expect((await clipsPlayed(page)).stopped).toBe(CLIPS.length - 1);
  expect(fetched.map((url) => new URL(url).pathname)).toEqual(CLIPS.map((clip) => clip.file));
});

test('a clip that ends lets go of its button', async ({ page }) => {
  await page.goto(LISTEN);
  const button = page.locator('button[data-clip="clown-horn"]');
  await button.click();
  await expect(button).toHaveAttribute('data-playing', '');
  await expect(button).not.toHaveAttribute('data-playing', { timeout: 5000 });
  await expect(button.locator('xpath=ancestor::section').locator('.card-status')).toHaveText(
    '#11, Clown horn: 1.0 seconds.',
  );
});

test('every button holds its own words, on a phone and a desktop', async ({ page }) => {
  for (const width of [320, 390, 768, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(LISTEN);
    const spills = await page.locator('.listen-play').evaluateAll((buttons) =>
      buttons
        .filter((button) => button.scrollWidth > button.clientWidth || button.scrollHeight > button.clientHeight)
        .map((button) => button.textContent.trim()),
    );
    expect(spills, `at ${width}`).toEqual([]);
  }
});

test("today's laughs play as the button makes them", async ({ page }) => {
  const fetched = soundRequests(page);
  await page.goto(LISTEN);
  const buttons = page.locator('button[data-synth]');
  await expect(buttons).toHaveCount(5);
  await expect(buttons.first()).toHaveText('Tier 1: Polite Corporate Chuckle');
  await buttons.first().click();
  // laugh.js's tier 1 is two bursts.
  expect((await recorded(page)).sounds).toBe(2);
  await buttons.last().click();
  expect((await recorded(page)).sounds).toBe(2 + 6);
  expect((await clipsPlayed(page)).started).toEqual([]);
  expect(fetched).toEqual([]);
});
