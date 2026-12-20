// The harness drives the built site on `wrangler pages dev`, because only that runs
// the real _headers, _routes.json, 404 handling, and Pages Function. Run
// `npm run build` first. Set BASE_URL to aim the suite at another local copy.
import { defineConfig } from '@playwright/test';

const site = 'http://127.0.0.1:4471';
const brokenSite = 'http://127.0.0.1:4472';
const wrangler = (port, inspector) =>
  `wrangler pages dev --ip 127.0.0.1 --port ${port} --inspector-port ${inspector}`;
const server = {
  env: { WRANGLER_SEND_METRICS: 'false', CLOUDFLARE_CF_FETCH_ENABLED: 'false' },
  reuseExistingServer: false,
  timeout: 60_000,
};

export default defineConfig({
  testDir: 'test/e2e',
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  reporter: 'list',
  metadata: { brokenSite },
  use: {
    baseURL: process.env.BASE_URL ?? site,
    channel: 'chromium',
    launchOptions: {
      // Nothing in a test may reach the internet, the analytics server included.
      args: ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'],
    },
  },
  webServer: process.env.BASE_URL
    ? undefined
    : [
        { ...server, command: `npx ${wrangler(4471, 9471)}`, url: site },
        {
          ...server,
          command: `node test/e2e/make-broken-site.mjs && cd .wrangler/broken-site && npx ${wrangler(4472, 9472)}`,
          url: brokenSite,
        },
      ],
});
