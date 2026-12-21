// DS §11. `site` is the canonical host and a hardcoded literal: the canonical
// link, the Open Graph URLs, and every sitemap <loc> are built from it.
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  site: 'https://bahahaha.com',
  trailingSlash: 'always',
  build: { format: 'directory' },
  // Astro 7's default strips the space between adjacent inline elements (DS §2).
  compressHTML: true,
  // Reply links under /at/ are not pages in the build, so they never get in here. The
  // listen page is, and it is kept out: it is noindex and linked from nowhere.
  integrations: [
    sitemap({ lastmod: new Date(), filter: (page) => new URL(page).pathname !== '/listen/' }),
  ],
  vite: { plugins: [tailwindcss()] },
});
