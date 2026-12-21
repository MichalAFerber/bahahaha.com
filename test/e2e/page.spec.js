// The page itself: policy, layout, size of targets, contrast, and themes.
import { test, expect, ANALYTICS } from './fixtures.js';

const PATHS = ['/', '/at/your-crypto-pitch', '/14/at/your-crypto-pitch', '/docs/', '/laughs/', '/privacy/', '/terms/', '/nope'];
const THEMES = ['light', 'dark'];

test('nothing breaks the policy, and only analytics is asked for outside', async ({
  page,
  analytics,
  problems,
}) => {
  for (const path of PATHS) {
    const before = analytics.length;
    await page.goto(path, { waitUntil: 'networkidle' });
    expect(analytics.length, `${path} loads the analytics script`).toBe(before + 1);
    expect(await page.evaluate(() => window.stubbed), 'the stub ran').toBe(true);
    await expect(page.locator(`script[src="${ANALYTICS}"]`)).toHaveAttribute('data-domain', 'bahahaha.com');
  }
  // Chromium logs the 404 page's own status as an error. Nothing else may appear.
  expect(problems.filter((problem) => !/status of 404/.test(problem))).toEqual([]);
});

test('nothing runs off the page or into its neighbor', async ({ page }) => {
  for (const width of [320, 390, 767, 768, 979, 980, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    for (const path of [...PATHS, `/at/${'a'.repeat(200)}`, '/at/incomprehensibilities']) {
      await page.goto(path);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow, `${path.slice(0, 30)} at ${width}`).toBeLessThanOrEqual(0);
      const name = page.locator('.topbar .brand');
      const spill = await name.evaluate((element) => element.scrollWidth - element.clientWidth);
      expect(spill, `the site name runs into the buttons at ${width}`).toBeLessThanOrEqual(0);
    }
  }
});

test('a phone shows the headline and the whole button first', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const path of ['/', '/at/your-crypto-pitch']) {
    await page.goto(path);
    const headline = await page.locator('#headline').boundingBox();
    const button = await page.locator('#laugh-button').boundingBox();
    expect(headline.y, path).toBeGreaterThanOrEqual(0);
    expect(button.y + button.height + 12, `${path}, shadow included`).toBeLessThanOrEqual(844);
  }
});

test('every control is at least 44 by 44', async ({ page }) => {
  for (const width of [320, 390, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    for (const path of PATHS) {
      await page.goto(path);
      await page.locator('.skip-link').focus();
      // Links inside a sentence are exempt (WCAG 2.5.8).
      const small = await page.evaluate(() =>
        [...document.querySelectorAll('a, button, input, select')]
          .filter((element) => element.checkVisibility())
          .filter((element) => !element.matches('.prose :is(p, li) a:not(.action)'))
          .map((element) => {
            const { width, height } = element.getBoundingClientRect();
            return { name: element.textContent.trim() || element.id, width, height };
          })
          .filter((box) => box.width < 44 || box.height < 44),
      );
      expect(small, `${path} at ${width}`).toEqual([]);
    }
  }
});

test('text stands out from its background in both themes', async ({ page }) => {
  for (const colorScheme of THEMES) {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    let lowest = { ratio: Infinity };
    for (const path of PATHS) {
      await page.goto(path);
      for (let press = 0; press < (path === '/' ? 6 : 1); press += 1) {
        if (press > 0) await page.locator('#laugh-button').click();
        const results = await page.evaluate(measureContrast);
        expect(results.length).toBeGreaterThan(15);
        for (const result of results) {
          if (result.ratio < lowest.ratio) lowest = { path, ...result };
          const name = `${colorScheme} ${path} "${result.text}" ${result.color} on ${result.background}`;
          expect(result.ratio, name).toBeGreaterThanOrEqual(result.large ? 3 : 4.5);
        }
      }
    }
    console.log(
      `${colorScheme}: lowest contrast ${lowest.ratio.toFixed(2)}, "${lowest.text}" on ${lowest.path}`,
    );
  }
});

test('the toggle changes the theme, and the next visit remembers', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');
  const toggle = page.getByRole('button', { name: 'Dark mode' });
  const paper = () => page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);
  const light = await paper();
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');

  // Until a choice is made, the system decides, even mid-visit.
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  const dark = await paper();
  expect(dark).not.toBe(light);
  await page.emulateMedia({ colorScheme: 'light' });
  expect(await paper()).toBe(light);

  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  expect(await paper()).toBe(dark);
  await page.goto('/docs/');
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  expect(await paper()).toBe(dark);
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).colorScheme)).toBe('dark');

  // The privacy page says this is all that is saved.
  expect(await page.evaluate(() => JSON.stringify({ ...localStorage }))).toBe('{"theme":"dark"}');
  expect(await page.context().cookies()).toEqual([]);
});

test('the footer links to the laughs page on every page, between Docs and Support', async ({ page }) => {
  for (const path of PATHS) {
    await page.goto(path);
    const links = await page
      .locator('footer nav[aria-label="Resources"] a')
      .evaluateAll((anchors) => anchors.map((a) => [a.textContent.trim(), a.getAttribute('href')]));
    expect(links, path).toEqual([
      ['Docs', '/docs/'],
      ['Laughs', '/laughs/'],
      ['Support', 'https://github.com/TGWAB/bahahaha.com/issues'],
    ]);
  }
});

test('headings use the bundled font', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => document.fonts.ready);
  expect(await page.evaluate(() => document.fonts.check('800 20px "JetBrains Mono"'))).toBe(true);
  for (const heading of await page.locator('h1, h2').all()) {
    await expect(heading).toHaveCSS('font-family', /^"JetBrains Mono"/);
  }
});

/** Runs in the page: the contrast of every visible piece of text. */
function measureContrast() {
  const canvas = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  // Paints colors over one another and reads back what a person would see.
  const flatten = (colors) => {
    canvas.globalCompositeOperation = 'source-over';
    for (const color of colors) {
      canvas.fillStyle = color;
      canvas.fillRect(0, 0, 1, 1);
    }
    return [...canvas.getImageData(0, 0, 1, 1).data].slice(0, 3);
  };
  const luminance = (rgb) => {
    const [r, g, b] = rgb
      .map((value) => value / 255)
      .map((value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const root = getComputedStyle(document.documentElement);
  const paper = (name) => root.getPropertyValue(name).trim();
  // The body is a gradient under a glow, so text on it has to pass on all three.
  const papers = [[paper('--paper')], [paper('--paper-end')], [paper('--paper'), paper('--glow')]];

  const backgrounds = (element) => {
    for (let node = element; node !== document.body; node = node.parentElement) {
      const color = getComputedStyle(node).backgroundColor;
      if (color !== 'rgba(0, 0, 0, 0)') return [[color]];
    }
    return papers;
  };
  const measure = (text, color, element) => {
    const style = getComputedStyle(element);
    const size = parseFloat(style.fontSize);
    const ratios = backgrounds(element).map((layers) => {
      const background = flatten(layers);
      const pair = [luminance(background), luminance(flatten([...layers, color]))].sort((a, b) => b - a);
      return { ratio: (pair[0] + 0.05) / (pair[1] + 0.05), background: background.join() };
    });
    const worst = ratios.sort((a, b) => a.ratio - b.ratio)[0];
    const large = size >= 24 || (size >= 18.66 && Number(style.fontWeight) >= 700);
    return { text: text.slice(0, 30), color, large, ...worst };
  };

  const results = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const text = walker.currentNode.data.trim();
    const element = walker.currentNode.parentElement;
    if (text && element.checkVisibility() && !element.matches('script, style')) {
      results.push(measure(text, getComputedStyle(element).color, element));
    }
  }
  const field = document.querySelector('input');
  if (field) results.push(measure(field.placeholder, getComputedStyle(field, '::placeholder').color, field));
  return results;
}
