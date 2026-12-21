// The headline a link shows, and the form that makes links.
import { test, expect, recorded, played } from './fixtures.js';
import { CLIPS, SETS } from '../../src/features/laugh-clips.js';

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

test('the link maker keeps capitals and apostrophes', async ({ page, context }) => {
  await page.goto('/');
  const links = {
    'US Congress': `${HOME}at/US-Congress`,
    'Tom’s pitch': `${HOME}at/Tom's-pitch`,
    "the bosses'": `${HOME}at/the-bosses%27`,
  };
  for (const [typed, link] of Object.entries(links)) {
    await page.locator('#laugh-target').fill(typed);
    await expect(page.locator('#preview-url'), typed).toHaveText(link);
    expect(await copied(page, context), typed).toBe(link);
  }
  await page.goto(new URL(links['Tom’s pitch']).pathname);
  await expect(page.locator('#headline')).toHaveText("Someone is laughing at Tom's pitch.");
  await expect(page.locator('#preview-url')).toHaveText(links['Tom’s pitch']);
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

test('the laugh picker lists the escalation, then every laugh by set', async ({ page }) => {
  await page.goto('/');
  const picker = page.getByLabel('Which laugh?');
  await expect(picker).toHaveValue('');
  const groups = await picker.evaluate((select) => ({
    first: [select.options[0].value, select.options[0].textContent],
    sets: [...select.querySelectorAll('optgroup')].map((group) => ({
      label: group.label,
      options: [...group.querySelectorAll('option')].map((option) => [option.value, option.textContent]),
    })),
  }));
  expect(groups.first).toEqual(['', 'Escalating: tiers 1 to 5']);
  expect(groups.sets).toEqual(
    SETS.map((set) => ({
      label: `Set ${set.letter}: ${set.name}`,
      options: CLIPS.filter((clip) => clip.set === set.id).map((clip) => [String(clip.n), clip.name]),
    })),
  );
});

test('a pick plays at once, and stays silent with Sound off', async ({ page }) => {
  await page.goto('/');
  const picker = page.locator('#laugh-pick');
  await picker.selectOption('14');
  expect(await played(page, 1)).toEqual(['/sounds/sad-trombone.mp3']);
  await picker.selectOption('');
  expect(await played(page, 2)).toEqual(['/sounds/sad-trombone.mp3', '/sounds/audience-titter.mp3']);
  await picker.selectOption('3');
  expect((await played(page, 3))[2]).toBe('/sounds/hearty-laugh.mp3');

  await page.locator('#mute-toggle').click();
  await picker.selectOption('12');
  await expect(page.locator('#preview-url')).toHaveText(`${HOME}12/at/`);
  await page.waitForTimeout(800);
  expect((await recorded(page)).played).toHaveLength(3);
});

test('a picked laugh puts its number in the shown, copied, and shared link', async ({ page, context }) => {
  await page.goto('/');
  const picker = page.locator('#laugh-pick');
  await picker.selectOption('14');
  await expect(page.locator('#preview-url')).toHaveText(`${HOME}14/at/`);
  expect(await copied(page, context)).toBe(`${HOME}14/at/`);

  await page.locator('#laugh-target').fill('his sourdough');
  await expect(page.locator('#preview-url')).toHaveText(`${HOME}14/at/his-sourdough`);
  expect(await copied(page, context)).toBe(`${HOME}14/at/his-sourdough`);
  await page.locator('#share-link').click();

  await picker.selectOption('');
  await expect(page.locator('#preview-url')).toHaveText(`${HOME}at/his-sourdough`);
  await page.locator('#share-link').click();
  expect((await recorded(page)).shares).toEqual([
    { title: 'bahahaha.com', text: 'Someone is laughing at his sourdough.', url: `${HOME}14/at/his-sourdough` },
    { title: 'bahahaha.com', text: 'Someone is laughing at his sourdough.', url: `${HOME}at/his-sourdough` },
  ]);
});

test('on a link with a number, the picker starts on its laugh', async ({ page, context }) => {
  const pages = {
    '/14/at/your-crypto-pitch': ['14', `${HOME}14/at/your-crypto-pitch`],
    '/14/at/': ['14', `${HOME}14/at/`],
    '/16/at/your-crypto-pitch': ['', PITCH],
    '/abc/at/your-crypto-pitch': ['', PITCH],
    '/at/your-crypto-pitch': ['', PITCH],
  };
  for (const [path, [value, link]] of Object.entries(pages)) {
    await page.goto(path);
    await expect(page.locator('#laugh-pick'), path).toHaveValue(value);
    await expect(page.locator('#preview-url'), path).toHaveText(link);
    expect(await copied(page, context), path).toBe(link);
  }
  // The link it makes plays what it says.
  await page.goto('/14/at/your-crypto-pitch');
  await page.locator('#laugh-pick').selectOption('12');
  const link = new URL(await page.locator('#preview-url').innerText());
  expect(link.pathname).toBe('/12/at/your-crypto-pitch');
  await page.goto(link.pathname);
  await page.locator('#laugh-button').click();
  expect(await played(page, 1)).toEqual(['/sounds/rimshot.mp3']);
});
