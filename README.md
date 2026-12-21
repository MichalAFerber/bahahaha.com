# bahahaha.com

bahahaha.com is a joke reply link: one page with one big red laugh button, and a web address that says what the button is laughing at. It is a Class A project—public and open source under the MIT License.

**Live: [bahahaha.com](https://bahahaha.com/)** · [Docs](https://bahahaha.com/docs/) · [Laughs](https://bahahaha.com/laughs/) · [Privacy](https://bahahaha.com/privacy/)

Built to the TGWAB Dev Standards **v7.0.4** (internal).

## Features

- **A reply link for anything.** [bahahaha.com/at/your-crypto-pitch](https://bahahaha.com/at/your-crypto-pitch) says “Someone is laughing at your crypto pitch.”
- **A preview card that is in on it.** Paste the link into a chat, and the card shows the same line, in its title and drawn into its picture. X shows a link’s picture and domain but no title, so there the picture carries the joke. A phrase with a character the site’s font cannot draw, such as an emoji, keeps the plain picture.
- **Fifteen recorded laughs.** The button climbs five tiers of a studio audience, from Polite Studio Titter to Entire Studio Audience Loses It. A link with a laugh’s number plays that one laugh on every press: [bahahaha.com/14/at/your-crypto-pitch](https://bahahaha.com/14/at/your-crypto-pitch) is a sad trombone. The [docs](https://bahahaha.com/docs/#by-hand) list the numbers and teach the format, for links typed by hand.
- **A buzz to match** on phones that allow it. The Sound button turns both off.
- **A link maker** that shows exactly what it will copy or share, with a picker that plays each laugh.
- **Light and dark themes.** The page follows the system until you choose. It also respects reduced motion.

## How it works

| Path | What answers |
| --- | --- |
| `/` | The laugh page, static. `/?at=your+crypto+pitch` sets the headline in the browser. |
| `/at/<phrase>` | A Pages Function, [`functions/at/[[path]].js`](functions/at/%5B%5Bpath%5D%5D.js). It fetches the static laugh page and writes the phrase into the title, the descriptions, the preview tags, and the headline. It points `og:url` and the canonical link at the link itself, and `og:image` and `twitter:image` at the link’s own picture. |
| `/<n>/at/<phrase>` | The same Function, through [`functions/[n]/at/[[path]].js`](functions/%5Bn%5D/at/%5B%5Bpath%5D%5D.js). The page plays laugh `n` on every press. The number only picks the laugh, so the page and its card are those of `/at/<phrase>`, except that `og:url` and the canonical link keep the number. A number that is not a laugh’s, such as `0`, `16`, or `abc`, gets the plain page, and an `og:url` and a canonical link without it. With no phrase, the link is `/<n>/at/`. |
| `/og/<phrase>.png` | A second Function, [`functions/og/[[path]].js`](functions/og/%5B%5Bpath%5D%5D.js). It draws the link’s line, as in “Someone is laughing at your crypto pitch.”, on the `og.png` card, 1200×630, with [resvg](https://github.com/linebender/resvg) and the site’s own font. |
| `/docs/`, `/laughs/`, `/privacy/`, `/terms/` | Static pages. [`laughs.astro`](src/pages/laughs.astro) lists every laugh by set, with its number, its link, and a button that plays it. It shares its table, [`LaughTable.astro`](src/components/LaughTable.astro), with the docs. |
| `/sounds/<name>.mp3` | The 15 laughs, static. [`laugh-clips.js`](src/features/laugh-clips.js) gives each one its permanent number. |
| Anything else | A real 404. |

Chat apps read a page’s HTML and run no JavaScript, so the phrase has to be in the HTML before it is served. `public/_routes.json` limits the Functions to `/at/*`, `/*/at/*`, and `/og/*`, and everything else is a static file. A `*` there matches any number of path segments, so `/a/b/at/x` reaches the Functions too, and gets the 404 page because no Function file matches it. For the same reason a bare `/<n>/` cannot be routed without sending every page, `/docs/` included, through a Function, so a laugh with no phrase is `/<n>/at/`.

The laughs are recordings in [`public/sounds/`](public/sounds/), played with the Web Audio API. A page fetches the first laugh it will play once it is idle, fetches each other laugh only when it could play next, and decodes a laugh on the press that plays it. [`src/features/phrase.js`](src/features/phrase.js) reads the number out of a link for both the Function and the browser.

The picture is drawn when it is first asked for, and stored nowhere of ours. It never changes, so it is sent as `Cache-Control: public, max-age=31536000, immutable`, and the Function keeps it in Cloudflare’s cache, which may drop it and have it drawn again. A long line shrinks and wraps to fit beside the button. When a picture cannot be drawn, the answer is `og.png`, cached for five minutes, never an error, because chat apps keep a failed picture as long as a good one. [`src/og/`](src/og/) has the layout and the rules.

[`src/features/phrase.js`](src/features/phrase.js) decides what a phrase is. The Function and the browser both use it, so the card and the page always agree. It reads broken `%` escapes without failing, removes control characters and the marks that reverse text direction, and cuts long phrases at a word without splitting an emoji. A phrase reaches the page only as text, never as HTML.

If the reply link’s Function fails, the visitor still gets the static page, and the browser writes the headline.

Reply links answer with `X-Robots-Tag: noindex`, because anyone can write anything in one. A reply link’s canonical link is the link itself, the same address as its `og:url`.

## Develop

You need Node 24 or later.

```bash
npm ci
npm run dev       # the pages, without the Function
npm run preview   # builds, then runs the site and the Function on the Pages emulator
npm run lint
npm test          # the phrase rules, the sound files and their licenses, and the lint rule
npm run build && npx playwright install chromium && npm run test:e2e
```

The browser tests run against the built site on `wrangler pages dev`, so they cover the real headers, routes, and Function. They cannot reach the internet, and a stub answers for the analytics script.

`npm run brand` redraws the icons and `og.png` from `public/favicon.svg`, and the same card with no words on it, `src/og/backdrop.png.bin`, which the Function draws each link’s line on.

## Deploy

GitHub Actions deploys the site to the Cloudflare Pages project `bahahaha-com`. Nothing else does, so keep the project’s Git integration off.

- A merge to `main` goes to production, and a pull request gets a preview.
- [`deploy.yml`](.github/workflows/deploy.yml) needs the repository secret `CLOUDFLARE_API_TOKEN`, with the Cloudflare Pages Edit permission. Without it, the deploy is skipped and the workflow still passes.
- The canonical host is the apex, `https://bahahaha.com`. Redirect rules at Cloudflare, not files in this repository, send `www` and `bahahaha-com.pages.dev` there.

## Privacy

The site has no accounts, sets no cookies, and takes no uploads. The laughs are recordings served from this site.

The phrase in a reply link is part of the web address, so it is not private. Anyone with the link can read it, Cloudflare receives it, and so does our cookieless analytics (self-hosted Plausible). The Functions read the phrase to write the page and draw its picture, and do not store or log it. Cloudflare’s cache may keep a drawn picture for up to a year. The theme you choose is saved in your browser’s local storage. The [Privacy Policy](https://bahahaha.com/privacy/) has the details.

## Credits

| Component | Version | License | Used for |
| --- | --- | --- | --- |
| [JetBrains Mono](https://github.com/JetBrains/JetBrainsMono) ExtraBold, from [@fontsource/jetbrains-mono](https://fontsource.org/fonts/jetbrains-mono) | 5.3.1 | OFL-1.1 | Headings and the button, self-hosted, and the line in each preview picture |
| [resvg-wasm](https://github.com/thx/resvg-js) | 2.6.2 | MPL-2.0 | Drawing the preview pictures, in the Function |
| [Astro](https://astro.build/) | 7.5.2 | MIT | Building the pages |
| [@astrojs/sitemap](https://docs.astro.build/en/guides/integrations-guide/sitemap/) | 3.7.8 | MIT | The sitemap |
| [Tailwind CSS](https://tailwindcss.com/) | 4.3.5 | MIT | Styles |
| [Wrangler](https://developers.cloudflare.com/workers/wrangler/) | 4.175.0 | MIT OR Apache-2.0 | Local emulator and deploys |
| [Playwright](https://playwright.dev/) | 1.65.2 | Apache-2.0 | Browser tests, and drawing the icons |
| [ESLint](https://eslint.org/) | 10.17.0 | MIT | Linting |
| [GitHub mark](https://github.com/logos) | — | GitHub’s logo terms | The link to this repository |
| [Plausible](https://plausible.io/) | hosted | AGPL-3.0 | Page counts, on our own server |
| 14 recordings by 13 authors on [Freesound](https://freesound.org/) | — | CC0 1.0 | The 15 laughs, cut and leveled for this site. [`public/sounds/LICENSES.md`](public/sounds/LICENSES.md) names each source, its author, and the cut. |

The laughing button, the icons, and the preview picture were drawn for this site by Claude.

## Deviations

Departures from the standards, each with its reason, its date, and whether it is permanent.

- §8—analytics host—the tag, the policy, and the tests use `plausible.tgwab.us`, because the host the standard names is being retired—2026-12-20—review 2027-06-20
- §11—the trailing slash on canonical and `og:url` addresses—a reply link’s canonical link and `og:url` are the link as the link maker writes it, `/at/<phrase>` with no trailing slash, because that address answers 200 and is the one people share—2026-12-21—permanent
- §12—the shared API middleware—there is no API to put it in front of; the one Function sends the headers itself, from a module generated out of `public/_headers`—2026-12-20—permanent
- §15—the workerd globals test—it needs a Vitest pool this repository does not have; the browser tests run the Function on the emulator instead—2026-12-20—permanent

## License

[MIT](LICENSE). The bundled font keeps its own license, [OFL-1.1](public/fonts/OFL.txt). The Function’s copy of it, `src/og/JetBrainsMono-ExtraBold.ttf.bin`, is the two files in `public/fonts/` unpacked with wawoff2 2.0.1 and merged into one TrueType file with fontTools 4.69.1, because resvg cannot read woff2. Only the file’s timestamp changes when it is made again:

```bash
woff2_decompress.js JetBrainsMono-ExtraBold.latin.woff2 latin.ttf
woff2_decompress.js JetBrainsMono-ExtraBold.latin-ext.woff2 latin-ext.ttf
fonttools merge latin.ttf latin-ext.ttf --output-file=JetBrainsMono-ExtraBold.ttf.bin
```

© 2026 | Created with ❤️ by [Michal Ferber](https://michalferber.dev/), aka [TechGuyWithABeard](https://techguywithabeard.com/).
