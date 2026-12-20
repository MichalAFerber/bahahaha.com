// Every page in the suite gets this: a stand-in for the analytics script, and
// recorders for the browser features that leave no trace in the page.
import { test as base, expect } from '@playwright/test';

export const ANALYTICS = 'https://plausible.tgwab.us/js/script.js';

export const test = base.extend({
  // Requests for the analytics script, all answered by the stub.
  analytics: async ({}, use) => use([]), // eslint-disable-line no-empty-pattern
  // Policy violations, page errors, and requests that tried to leave the machine.
  problems: async ({}, use) => use([]), // eslint-disable-line no-empty-pattern

  page: async ({ page, baseURL, analytics, problems }, use) => {
    page.on('pageerror', (error) => problems.push(`error: ${error.message}`));
    page.on('console', (message) => {
      if (message.type() === 'error') problems.push(`console: ${message.text()}`);
    });
    await page.route(
      (url) => url.origin !== new URL(baseURL).origin && url.protocol.startsWith('http'),
      (route) => {
        const url = route.request().url();
        if (url === ANALYTICS) {
          analytics.push(url);
          return route.fulfill({ contentType: 'application/javascript', body: 'window.stubbed = true;' });
        }
        // The server under test on another port, as in broken.spec.js.
        if (new URL(url).hostname === '127.0.0.1') return route.continue();
        problems.push(`left the machine: ${url}`);
        return route.abort();
      },
    );
    await page.addInitScript(() => {
      window.recorded = { buzzes: [], shares: [], sounds: 0, audio: null };
      navigator.vibrate = (pattern) => window.recorded.buzzes.push(pattern);
      navigator.share = async (data) => void window.recorded.shares.push(data);
      const start = AudioScheduledSourceNode.prototype.start;
      OscillatorNode.prototype.start = function (...args) {
        window.recorded.sounds += 1;
        window.recorded.audio = this.context;
        return start.apply(this, args);
      };
    });
    await use(page);
  },
});

export { expect };
export const recorded = (page) =>
  page.evaluate(() => ({ ...window.recorded, audio: window.recorded.audio?.state }));
