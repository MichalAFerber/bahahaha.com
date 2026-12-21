// The button: what it says, how it sounds, and when it keeps quiet.
import { test, expect, recorded, played, soundRequests } from './fixtures.js';
import { CLIPS } from '../../src/features/laugh-clips.js';

const TIERS = [
  ['heh', 'Polite Studio Titter', '/sounds/audience-titter.mp3'],
  ['HA', 'Obligatory Dad-Joke Groan', '/sounds/dad-joke-groan.mp3'],
  ['HAHA', 'Prerecorded Sitcom Laugh', '/sounds/sitcom-laugh.mp3'],
  ['AHAHA', 'Two-Drink-Minimum Comedy Club', '/sounds/comedy-club.mp3'],
  ['BAHAHA', 'Entire Studio Audience Loses It', '/sounds/audience-roar.mp3'],
];
const FIRST = TIERS[0][2];

/** Presses the button `times` times, each after the last one's laugh has started. */
async function press(page, times) {
  const before = (await recorded(page)).played.length;
  for (let i = 1; i <= times; i += 1) {
    await page.locator('#laugh-button').click();
    await played(page, before + i);
  }
  return (await recorded(page)).played.slice(before);
}

test('five presses climb five tiers of the laugh track, and the fifth repeats', async ({ page }) => {
  for (const path of ['/', '/at/your-crypto-pitch']) {
    await page.goto(path);
    const button = page.locator('#laugh-button');
    await expect(button).toHaveText('HA');
    await expect(page.locator('#tier-caption')).toHaveText('Tap to begin the laughing.');
    for (const [i, [label, name]] of [...TIERS, TIERS[4]].entries()) {
      await button.click();
      await expect(button).toHaveText(label);
      const tier = Math.min(i + 1, 5);
      await expect(page.locator('#tier-caption')).toHaveText(`Tier ${tier} of 5: ${name}`);
      await played(page, i + 1);
    }
    expect((await recorded(page)).played, path).toEqual([...TIERS.map(([, , file]) => file), TIERS[4][2]]);
  }
});

test('a press makes a sound and a buzz', async ({ page }) => {
  await page.goto('/');
  await page.locator('#laugh-button').click();
  expect(await played(page, 1)).toEqual([FIRST]);
  const { audio, buzzes } = await recorded(page);
  expect(audio, 'the page policy lets a press play sound').toBe('running');
  expect(buzzes).toEqual([[18]]);
});

test('with sound off, a press makes neither', async ({ page }) => {
  await page.goto('/');
  await page.locator('#mute-toggle').click();
  await page.locator('#laugh-button').click();
  await expect(page.locator('#tier-caption')).toHaveText('Tier 1 of 5: Polite Studio Titter');
  await page.waitForTimeout(500);
  const { played: sounds, buzzes } = await recorded(page);
  expect(sounds).toEqual([]);
  expect(buzzes.filter((pattern) => pattern !== 0)).toEqual([]);

  await page.locator('#mute-toggle').click();
  await page.locator('#laugh-button').click();
  expect(await played(page, 1)).toEqual([TIERS[1][2]]);
});

test('a link with a number plays that one laugh on every press', async ({ page }) => {
  const trombone = CLIPS.find((clip) => clip.n === 14);
  for (const path of ['/14/at/your-crypto-pitch', '/14/at/', '/14/at']) {
    await page.goto(path);
    expect(await press(page, 6), path).toEqual(Array(6).fill(trombone.file));
    await expect(page.locator('#tier-caption')).toHaveText('Laugh #14: Sad trombone');
    await expect(page.locator('#laugh-button')).toHaveText(TIERS[trombone.tier - 1][0]);
  }
  await page.goto('/6/at/your-crypto-pitch');
  expect(await press(page, 3)).toEqual(Array(3).fill(FIRST));
  await expect(page.locator('#tier-caption')).toHaveText('Laugh #6: Audience titter');
});

test('a link with a bad number climbs the tiers as usual', async ({ page }) => {
  for (const n of ['0', '16', '-3', '1.5', 'abc', '99999999999999999999']) {
    await page.goto(`/${n}/at/your-crypto-pitch`);
    await expect(page.locator('#headline')).toHaveText('Someone is laughing at your crypto pitch.');
    expect(await press(page, 2), n).toEqual([TIERS[0][2], TIERS[1][2]]);
    await expect(page.locator('#tier-caption')).toHaveText(`Tier 2 of 5: ${TIERS[1][1]}`);
  }
});

test('a page fetches only its first laugh before a press, and decodes nothing', async ({ page }) => {
  const pages = {
    '/': [FIRST],
    '/at/your-crypto-pitch': [FIRST],
    '/16/at/your-crypto-pitch': [FIRST],
    '/14/at/your-crypto-pitch': ['/sounds/sad-trombone.mp3'],
    '/docs/': [],
    '/laughs/': [],
    '/privacy/': [],
  };
  for (const [path, expected] of Object.entries(pages)) {
    const requests = soundRequests(page);
    await page.goto(path, { waitUntil: 'networkidle' });
    await expect.poll(() => requests.length, { message: path }).toBe(expected.length);
    // Longer than the wait for an idle moment, so a late fetch would be seen.
    await page.waitForTimeout(2500);
    expect(requests, path).toEqual(expected);
    expect((await recorded(page)).decoded, path).toEqual([]);
    page.removeAllListeners('request');
  }
});

test('a press decodes the fetched laugh without fetching it again, and fetches the next tier', async ({
  page,
}) => {
  const requests = soundRequests(page);
  await page.goto('/', { waitUntil: 'networkidle' });
  await expect.poll(() => requests.length).toBe(1);
  await press(page, 1);
  await expect.poll(() => requests.length).toBe(2);
  expect(requests).toEqual([FIRST, TIERS[1][2]]);
  expect((await recorded(page)).decoded).toEqual([FIRST]);
  await press(page, 1);
  await expect.poll(() => requests.length).toBe(3);
  expect(requests).toEqual(TIERS.slice(0, 3).map(([, , file]) => file));
});

test('a new press cuts off the laugh before it', async ({ page }) => {
  await page.goto('/');
  await press(page, 1);
  // The titter is two seconds long, so it is still playing when the next press lands.
  const stops = await page.evaluate(async () => {
    const stopped = [];
    const stop = AudioScheduledSourceNode.prototype.stop;
    AudioBufferSourceNode.prototype.stop = function (...args) {
      stopped.push(args[0] > 0);
      return stop.apply(this, args);
    };
    document.getElementById('laugh-button').click();
    await new Promise((resolve) => setTimeout(resolve, 300));
    return stopped;
  });
  expect(stops).toEqual([true]);
});

test('no laugh is ever synthesized', async ({ page }) => {
  const oscillators = async () => (await recorded(page)).oscillators;
  await page.goto('/');
  await page.locator('#laugh-button').click();
  await page.waitForTimeout(500);
  expect(await oscillators(), 'the first press').toBe(0);
  await press(page, 5);
  await page.locator('#laugh-pick').selectOption('11');
  await played(page, 7);
  expect(await oscillators(), 'every tier, and the picker').toBe(0);

  await page.goto('/14/at/your-crypto-pitch');
  await press(page, 2);
  expect(await oscillators(), 'a link with a number').toBe(0);

  await page.goto('/docs/');
  await page.locator('button[data-clip="15"]').click();
  await played(page, 1);
  expect(await oscillators(), 'the docs').toBe(0);
});

test('the sound button is named by its own words, and only its state changes', async ({ page }) => {
  await page.goto('/');
  const toggle = page.locator('#mute-toggle');
  const words = (await toggle.innerText()).trim();
  await expect(toggle).toHaveAccessibleName(words);
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await toggle.click();
  await expect(toggle).toHaveAccessibleName(words);
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
});

test('the reduced-motion setting is followed, even when it changes mid-visit', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const motion = () =>
    page.locator('#laugh-button').evaluate((element) => {
      element.click();
      const style = getComputedStyle(element);
      return { animation: style.animationName, transition: style.transitionDuration };
    });
  expect(await motion()).toEqual({ animation: 'none', transition: '0s' });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  expect((await motion()).animation).toBe('laugh-spring');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect(await motion()).toEqual({ animation: 'none', transition: '0s' });
});
