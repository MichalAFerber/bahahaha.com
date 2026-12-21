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
      // played: the file behind each sound that started. decoded: each file decoded.
      // oscillators: every oscillator made or started, which is synthesis.
      window.recorded = { buzzes: [], shares: [], played: [], decoded: [], oscillators: 0, audio: null };
      navigator.vibrate = (pattern) => window.recorded.buzzes.push(pattern);
      navigator.share = async (data) => void window.recorded.shares.push(data);

      // Follows a file from the bytes a fetch read, to the buffer they decoded to, to
      // the source that played it.
      const fileOf = new WeakMap();
      const read = Response.prototype.arrayBuffer;
      Response.prototype.arrayBuffer = async function () {
        const bytes = await read.call(this);
        fileOf.set(bytes, new URL(this.url).pathname);
        return bytes;
      };
      const decode = BaseAudioContext.prototype.decodeAudioData;
      BaseAudioContext.prototype.decodeAudioData = async function (bytes, ...rest) {
        const file = fileOf.get(bytes) ?? 'unknown';
        window.recorded.decoded.push(file);
        const buffer = await decode.call(this, bytes, ...rest);
        fileOf.set(buffer, file);
        return buffer;
      };
      const startBuffer = AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start = function (...args) {
        window.recorded.played.push(fileOf.get(this.buffer) ?? 'unknown');
        window.recorded.audio = this.context;
        return startBuffer.apply(this, args);
      };
      // On the base class, so every kind of context is covered.
      const createOscillator = BaseAudioContext.prototype.createOscillator;
      BaseAudioContext.prototype.createOscillator = function (...args) {
        window.recorded.oscillators += 1;
        return createOscillator.apply(this, args);
      };
      const start = AudioScheduledSourceNode.prototype.start;
      OscillatorNode.prototype.start = function (...args) {
        window.recorded.oscillators += 1;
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

/** The sound files a page has asked the server for, in order, from now on. */
export function soundRequests(page) {
  const files = [];
  page.on('request', (request) => {
    const { pathname } = new URL(request.url());
    if (pathname.endsWith('.mp3')) files.push(pathname);
  });
  return files;
}

/** Waits until `count` sounds have started, then returns their files. */
export async function played(page, count) {
  await expect
    .poll(async () => (await recorded(page)).played.length, { timeout: 5000, intervals: [50] })
    .toBe(count);
  return (await recorded(page)).played;
}
