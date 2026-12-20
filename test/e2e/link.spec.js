// The headline a link shows, and the form that makes links.
import { test, expect, recorded } from './fixtures.js';

const HOME = 'https://bahahaha.com/';
const PITCH = `${HOME}at/your-crypto-pitch`;

async function copied(page, context) {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.locator('#copy-link').click();
  await expect(page.locator('#copy-status')).toHaveText('Copied!');
  return page.evaluate(() => navigator.clipboard.readText());
}

test('a reply link and ?at= both show the phrase', async ({ page }) => {
  for (const path of ['/at/your-crypto-pitch', '/?at=your-crypto-pitch', '/?at=your+crypto+pitch']) {
    const response = await page.goto(path);
    expect(response.status(), path).toBe(200);
    await expect(page.locator('#headline')).toHaveText('Someone is laughing at your crypto pitch.');
    await expect(page).toHaveTitle('bahahaha.com — Someone is laughing at your crypto pitch.');
  }
});

test('markup in a phrase reaches the page as text', async ({ page, problems }) => {
  for (const path of ['/at/', '/?at=']) {
    await page.goto(path + encodeURIComponent('"><img src=x onerror="window.owned=1"><script>'));
    await expect(page.locator('#headline')).toContainText('"img src=x onerror="window.owned=1"script');
    expect(await page.locator('#headline *').count()).toBe(0);
    expect(await page.evaluate(() => window.owned)).toBeUndefined();
  }
  expect(problems).toEqual([]);
});

test('with an empty box, the link is to what the visitor sees', async ({ page, context }) => {
  await page.goto('/');
  await expect(page.locator('#preview-url')).toHaveText(HOME);
  expect(await copied(page, context)).toBe(HOME);

  await page.goto('/at/your-crypto-pitch');
  await expect(page.locator('#preview-url')).toHaveText(PITCH);
  expect(await copied(page, context)).toBe(PITCH);
});

test('the box shows exactly what is copied', async ({ page, context }) => {
  await page.goto('/at/your-crypto-pitch');
  for (const typed of ['Our Q3 synergy deck!', '🚀🌕', 'café', '!!!']) {
    await page.locator('#laugh-target').fill(typed);
    const shown = await page.locator('#preview-url').innerText();
    expect(await copied(page, context), typed).toBe(shown);
  }
  // Nothing in "!!!" can go in a link, so it is back to the current phrase.
  await expect(page.locator('#preview-url')).toHaveText(PITCH);
});

test('emoji survive the trip through a link', async ({ page }) => {
  await page.goto('/');
  await page.locator('#laugh-target').fill('🚀🌕');
  const link = new URL(await page.locator('#preview-url').innerText());
  await page.goto(link.pathname);
  await expect(page.locator('#headline')).toHaveText('Someone is laughing at 🚀🌕.');
});

test('a long phrase is cut between whole characters', async ({ page }) => {
  await page.goto('/');
  await page.locator('#laugh-target').fill(`x${'🚀'.repeat(59)}`);
  const link = new URL(await page.locator('#preview-url').innerText());
  expect(() => decodeURIComponent(link.pathname)).not.toThrow();
  await page.goto(link.pathname);
  await expect(page.locator('#headline')).toHaveText(`Someone is laughing at x${'🚀'.repeat(59)}.`);
});

test('Share sends the phrase in the box, not the one on the page', async ({ page }) => {
  await page.goto('/at/your-crypto-pitch');
  await page.locator('#laugh-target').fill('his sourdough');
  await page.locator('#share-link').click();
  await page.locator('#laugh-target').fill('');
  await page.locator('#share-link').click();
  const { shares } = await recorded(page);
  expect(shares).toEqual([
    {
      title: 'bahahaha.com',
      text: 'Someone is laughing at his sourdough.',
      url: `${HOME}at/his-sourdough`,
    },
    { title: 'bahahaha.com', text: 'Someone is laughing at your crypto pitch.', url: PITCH },
  ]);
});

test('without a clipboard, the visitor is told to copy by hand', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => {
    navigator.clipboard.writeText = () => Promise.reject(new Error('denied'));
  });
  await page.locator('#copy-link').click();
  await expect(page.locator('#copy-status')).toHaveText(
    'Copy failed. Select the link and copy it manually.',
  );
  await expect(page.locator('#copy-link')).toHaveText('Copy Link');
});
