# bahahaha.com

A joke reply link: one page with a big red laugh button, and `/at/<phrase>` addresses that change its headline and its preview card; `/<n>/at/<phrase>` also picks which of the 15 recorded laughs the button plays. Astro and Tailwind build static pages. One Cloudflare Pages Function rewrites the HTML of `/at/*` and `/<n>/at/*`, and another draws each link’s preview picture at `/og/<phrase>.png`. They store nothing and call no other service. `README.md` has the routes, the deploy path, and the privacy facts.

## Governing standard

This repo is Class A and is governed by **tgwab-standards**, which is private and not vendored here. In the workspace, read it at `../tgwab-standards/` instead of from memory. Do not link to it from this repo, because this repo is public.

Sections that come up most here: §1 (header, footer, and the exact credit line), §11 (head tags and plumbing files), §12 (the policy in `public/_headers`), §14 (targets, contrast, and motion), and §15 (CI and the harness). When a `DS §N` citation here disagrees with the standard, the standard wins. Deviations go in `README.md`, never here.

## Commands

- `npm run dev` serves the pages without the Function, so `/at/…` is a 404 there. Use `npm run preview` for reply links.
- `npm run build` runs `scripts/generate-site-headers.mjs` first. A bare `astro build` in a fresh clone leaves the Function without a file it imports.
- `npm test` runs the fast tests. For one file, run `node --test test/phrase.test.js`.
- `npm run test:e2e` needs a build first. For one file, run `npx playwright test link`; for one test, add `-g "Share"`. It uses ports 4471, 4472, 9471, and 9472.
- Deploys happen only in GitHub Actions. Do not run `wrangler pages deploy`.

## Architecture

- `src/features/phrase.js` is the one definition of a phrase and of the laugh number in a link: decoding, cleanup, length, and the link. The browser bundle and the Function both import it, so it must stay free of DOM and Worker APIs. If the two disagree, the card says one thing and the page another.
- The Function finds what to rewrite by the tag names in `src/layouts/Base.astro` and by `h1#headline` in `src/pages/index.astro`. Rename one and the card quietly goes back to the plain line. `routes.spec.js` catches it.
- `src/features/laugh-clips.js` numbers the recordings in `public/sounds/`. Links carry those numbers, so the list is append-only. `test/sounds.test.js` holds every number given out and fails on a sound file with no row in `public/sounds/LICENSES.md`. The button’s five tiers are set B, in `TIERS` in `laugh.js`, and `/docs/` builds its tables from both files.
- `public/_headers` is the only written copy of the security headers. Pages applies that file to static files only, so the Functions send the same set through `src/function-response.js`, from the generated `src/generated/site-headers.js`.
- The picture is `src/og/backdrop.png.bin` (og.png with no words, from `npm run brand`) plus the line, laid out by `src/og/card.js` from the numbers in `scripts/render-brand.mjs`. Change the card in both. `test/og.test.js` checks that the picture of og.png’s own line matches og.png.

## Traps

- `/at/*` cannot go back to a `_redirects` rewrite. Cloudflare drops `/at/* /index.html 200` as an infinite loop, and reply links then answer 404. They still looked right in a browser when the 404 page was a copy of the app.
- `HTMLRewriter`’s `setAttribute` escapes quotes but not `&`, so the Function escapes `&` itself.
- The `deploy` workflow skips green when it has no Cloudflare credential. A green run is not proof of a deploy.
- The credit line’s styles are in `global.css`. A scoped style in `Footer.astro` would add an attribute to the line, which DS §1 fixes exactly.
- The emulator serves `/_routes.json` as a file. Production does not.
- A `*` in `_routes.json` matches any number of path segments, so no rule matches exactly one. That is why a laugh with no phrase is `/<n>/at/` and not `/<n>/`, which would need `/*/` and so route every page through the Function.
- Phrases are never logged, so the Function’s error message leaves the phrase out. The Privacy Policy promises this.
- `security.txt` has an `Expires` date. `routes.spec.js` fails when it passes.
- A picture is cached as never changing, in Cloudflare and in the emulator’s `.wrangler/state`. After changing how it looks, delete `.wrangler/state` before testing, and expect old pictures to linger in Cloudflare’s cache unless it is purged.
