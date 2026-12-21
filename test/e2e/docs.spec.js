// The docs' table of numbered laughs, which is built from laugh-clips.js.
import { test, expect, played, soundRequests } from './fixtures.js';
import { CLIPS, SETS } from '../../src/features/laugh-clips.js';

test('the docs list every numbered laugh by set, each with a play button', async ({ page }) => {
  await page.goto('/docs/');
  const sets = await page.locator('#laugh-numbers tbody').evaluateAll((groups) =>
    groups.map((group) => ({
      set: group.querySelector('th[scope="rowgroup"]')?.textContent.trim(),
      rows: [...group.rows].slice(1).map((tr) => {
        const button = tr.querySelector('button');
        return {
          cells: [...tr.cells].map((cell) => cell.textContent.trim()),
          clip: button?.dataset.clip,
          name: button?.getAttribute('aria-label'),
        };
      }),
    })),
  );
  expect(sets).toEqual(
    SETS.map((set) => ({
      set: `Set ${set.letter}: ${set.name}`,
      rows: CLIPS.filter((clip) => clip.set === set.id).map((clip) => ({
        cells: [String(clip.n), clip.name, 'Play'],
        clip: String(clip.n),
        name: `Play ${clip.n}, ${clip.name}`,
      })),
    })),
  );
  expect(sets.flatMap(({ rows }) => rows)).toHaveLength(CLIPS.length);
  // Also in the HTML as served, for a reader with no JavaScript.
  const html = await (await page.request.get('/docs/')).text();
  for (const clip of CLIPS) expect(html).toContain(`data-clip="${clip.n}"`);
});

test('each play button plays its laugh, and nothing downloads before a press', async ({ page }) => {
  const requests = soundRequests(page);
  await page.goto('/docs/', { waitUntil: 'networkidle' });
  await page.waitForTimeout(2500);
  expect(requests).toEqual([]);
  for (const [i, clip] of CLIPS.entries()) {
    await page.getByRole('button', { name: `Play ${clip.n}, ${clip.name}` }).click();
    expect((await played(page, i + 1))[i], clip.id).toBe(clip.file);
  }
  expect(requests).toEqual(CLIPS.map((clip) => clip.file));
});

test('the docs teach the link format with examples that work', async ({ page }) => {
  await page.goto('/docs/');
  const section = page.locator('#by-hand ~ *');
  await expect(page.locator('#by-hand')).toHaveText('Make a link by hand');
  await expect(page.locator('#how-it-works ~ p a[href="#by-hand"]')).toHaveText('Make a link by hand');
  const examples = await section
    .locator('code')
    .evaluateAll((codes) =>
      codes.map((code) => code.textContent).filter((text) => /^https:\/\/bahahaha\.com\/\d+\/at\/./.test(text)),
    );
  expect(examples.length).toBeGreaterThanOrEqual(2);
  for (const example of examples) {
    const { pathname } = new URL(example);
    const clip = CLIPS.find((each) => each.n === Number(pathname.split('/')[1]));
    expect(clip, example).toBeTruthy();
    await page.goto(pathname);
    await page.locator('#laugh-button').click();
    expect(await played(page, 1), example).toEqual([clip.file]);
    await page.goto('/docs/');
  }
});
