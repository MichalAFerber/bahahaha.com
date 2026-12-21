// The laughs page: every numbered laugh, by set, from the same table as the docs.
import { test, expect, played, recorded, soundRequests } from './fixtures.js';
import { CLIPS, SETS } from '../../src/features/laugh-clips.js';

test('the laughs page lists every laugh by set, with its blurb, a play button, and its link', async ({ page }) => {
  await page.goto('/laughs/');
  const sets = await page.locator('#laugh-numbers tbody').evaluateAll((groups) =>
    groups.map((group) => {
      const [heading, blurb, ...rows] = group.rows;
      return {
        set: heading.querySelector('th[scope="rowgroup"]')?.textContent.trim(),
        blurb: blurb.textContent.trim(),
        rows: rows.map((tr) => {
          const [number, name, play] = tr.cells;
          const button = play.querySelector('button');
          return {
            number: number.textContent.trim(),
            name: name.firstChild.textContent.trim(),
            link: name.querySelector('code')?.textContent,
            play: play.textContent.trim(),
            clip: button?.dataset.clip,
            label: button?.getAttribute('aria-label'),
          };
        }),
      };
    }),
  );
  expect(sets).toEqual(
    SETS.map((set) => ({
      set: `Set ${set.letter}: ${set.name}`,
      blurb: set.blurb,
      rows: CLIPS.filter((clip) => clip.set === set.id).map((clip) => ({
        number: String(clip.n),
        name: clip.name,
        link: `bahahaha.com/${clip.n}/at/…`,
        play: 'Play',
        clip: String(clip.n),
        label: `Play ${clip.n}, ${clip.name}`,
      })),
    })),
  );
  expect(sets.flatMap(({ rows }) => rows)).toHaveLength(CLIPS.length);
  await expect(page.locator('a[href="/docs/#by-hand"]')).toHaveText('Make a link by hand');
  // Also in the HTML as served, for a reader with no JavaScript.
  const html = await (await page.request.get('/laughs/')).text();
  for (const clip of CLIPS) expect(html).toContain(`data-clip="${clip.n}"`);
});

test('a play button fetches and plays only its own laugh, and nothing downloads before a press', async ({
  page,
}) => {
  const requests = soundRequests(page);
  await page.goto('/laughs/', { waitUntil: 'networkidle' });
  // Longer than the wait for an idle moment, so a prefetch would be seen.
  await page.waitForTimeout(2500);
  expect(requests).toEqual([]);
  expect((await recorded(page)).decoded).toEqual([]);
  for (const [i, clip] of CLIPS.entries()) {
    await page.getByRole('button', { name: `Play ${clip.n}, ${clip.name}` }).click();
    expect((await played(page, i + 1))[i], clip.id).toBe(clip.file);
    expect(requests, clip.id).toEqual(CLIPS.slice(0, i + 1).map(({ file }) => file));
    expect((await recorded(page)).decoded, clip.id).toEqual(requests);
  }
});

test('the docs and the laughs page render the same rows, from one table', async ({ page }) => {
  // The markup each page shares: the header row, each set's heading, and each laugh's
  // number, name, and play button. The laughs page adds only the blurbs and the links.
  const shared = () =>
    page.locator('#laugh-numbers').evaluate((table) => {
      const html = (cell) => {
        const copy = cell.cloneNode(true);
        copy.querySelector('code')?.remove();
        return copy.outerHTML;
      };
      return [
        table.tHead.outerHTML,
        ...[...table.tBodies].flatMap((group) =>
          [...group.rows]
            .filter((tr) => tr.querySelector('th[scope="rowgroup"], button'))
            .map((tr) => [...tr.cells].map(html).join('')),
        ),
      ];
    });
  await page.goto('/docs/');
  const docs = await shared();
  await page.goto('/laughs/');
  const laughs = await shared();
  expect(docs).toHaveLength(1 + SETS.length + CLIPS.length);
  expect(laughs).toEqual(docs);
  expect(await page.locator('#laugh-numbers code').count()).toBe(CLIPS.length);
});
