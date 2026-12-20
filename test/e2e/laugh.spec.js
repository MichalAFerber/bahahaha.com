// The button: what it says, how it sounds, and when it keeps quiet.
import { test, expect, recorded } from './fixtures.js';

const TIERS = [
  ['heh', 'Polite Corporate Chuckle'],
  ['HA', 'Genuine Snort'],
  ['HAHA', 'Sitcom Studio Laugh'],
  ['AHAHA', 'Unhinged Cackle'],
  ['MWA', 'Full Supervillain Monologue Laugh'],
];

test('five presses climb five tiers, and the fifth repeats', async ({ page }) => {
  await page.goto('/');
  const button = page.locator('#laugh-button');
  await expect(button).toHaveText('HA');
  await expect(page.locator('#tier-caption')).toHaveText('Tap to begin the laughing.');
  for (const [i, [label, name]] of [...TIERS, TIERS[4]].entries()) {
    await button.click();
    await expect(button).toHaveText(label);
    const tier = Math.min(i + 1, 5);
    await expect(page.locator('#tier-caption')).toHaveText(`Tier ${tier} of 5: ${name}`);
  }
});

test('a press makes a sound and a buzz', async ({ page }) => {
  await page.goto('/');
  await page.locator('#laugh-button').click();
  const { sounds, audio, buzzes } = await recorded(page);
  expect(sounds).toBe(2);
  expect(audio, 'the page policy lets a press play sound').toBe('running');
  expect(buzzes).toEqual([[18]]);
});

test('with sound off, a press makes neither', async ({ page }) => {
  await page.goto('/');
  await page.locator('#mute-toggle').click();
  await page.locator('#laugh-button').click();
  await expect(page.locator('#tier-caption')).toHaveText('Tier 1 of 5: Polite Corporate Chuckle');
  const { sounds, buzzes } = await recorded(page);
  expect(sounds).toBe(0);
  expect(buzzes.filter((pattern) => pattern !== 0)).toEqual([]);

  await page.locator('#mute-toggle').click();
  await page.locator('#laugh-button').click();
  expect((await recorded(page)).sounds).toBeGreaterThan(0);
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
