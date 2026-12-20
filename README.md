# bahahaha.com

bahahaha.com is a joke reply link: one page with one big red laugh button, and a web address that says what the button is laughing at. It is a Class A project—public and open source under the MIT License.

**Live: [bahahaha.com](https://bahahaha.com/)** · [Docs](https://bahahaha.com/docs/) · [Privacy](https://bahahaha.com/privacy/)

Built to the TGWAB Dev Standards **v7.0.4** (internal).

## Features

- **A reply link for anything.** [bahahaha.com/at/your-crypto-pitch](https://bahahaha.com/at/your-crypto-pitch) says “Someone is laughing at your crypto pitch.”
- **A preview card that is in on it.** Paste the link into a chat, and the card shows the same line.
- **Five laughs**, from Polite Corporate Chuckle to Full Supervillain Monologue Laugh. The browser synthesizes each one with the Web Audio API.
- **A buzz to match** on phones that allow it. The Sound button turns both off.
- **A link maker** that shows exactly what it will copy or share.
- **Light and dark themes.** The page follows the system until you choose. It also respects reduced motion.

## How it works

| Path | What answers |
| --- | --- |
| `/` | The laugh page, static. `/?at=your+crypto+pitch` sets the headline in the browser. |
| `/at/<phrase>` | One Pages Function, [`functions/at/[[path]].js`](functions/at/%5B%5Bpath%5D%5D.js). It fetches the static laugh page and writes the phrase into the title, the descriptions, the preview tags, and the headline. |
| `/docs/`, `/privacy/`, `/terms/` | Static pages. |
| Anything else | A real 404. |

Chat apps read a page’s HTML and run no JavaScript, so the phrase has to be in the HTML before it is served. `public/_routes.json` limits the Function to `/at/*`, and everything else is a static file.

[`src/features/phrase.js`](src/features/phrase.js) decides what a phrase is. The Function and the browser both use it, so the card and the page always agree. It reads broken `%` escapes without failing, removes control characters and the marks that reverse text direction, and cuts long phrases at a word without splitting an emoji. A phrase reaches the page only as text, never as HTML.

If the Function fails, the visitor still gets the static page, and the browser writes the headline.

Reply links answer with `X-Robots-Tag: noindex` and a canonical link to the home page, because anyone can write anything in one.

## Develop

You need Node 24 or later.

```bash
npm ci
npm run dev       # the pages, without the Function
npm run preview   # builds, then runs the site and the Function on the Pages emulator
npm run lint
npm test          # the phrase rules and the lint rule
npm run build && npx playwright install chromium && npm run test:e2e
```

The browser tests run against the built site on `wrangler pages dev`, so they cover the real headers, routes, and Function. They cannot reach the internet, and a stub answers for the analytics script.

`npm run brand` redraws the icons and `og.png` from `public/favicon.svg`.

## Deploy

GitHub Actions deploys the site to the Cloudflare Pages project `bahahaha-com`. Nothing else does, so keep the project’s Git integration off.

- A merge to `main` goes to production, and a pull request gets a preview.
- [`deploy.yml`](.github/workflows/deploy.yml) needs the repository secret `CLOUDFLARE_API_TOKEN`, with the Cloudflare Pages Edit permission. Without it, the deploy is skipped and the workflow still passes.
- The canonical host is the apex, `https://bahahaha.com`. Redirect rules at Cloudflare, not files in this repository, send `www` and `bahahaha-com.pages.dev` there.

## Privacy

The site has no accounts, sets no cookies, and takes no uploads. The laughs are made in the browser.

The phrase in a reply link is part of the web address, so it is not private. Anyone with the link can read it, Cloudflare receives it, and so does our cookieless analytics (self-hosted Plausible). The Function reads the phrase to write the page, and does not store or log it. The theme you choose is saved in your browser’s local storage. The [Privacy Policy](https://bahahaha.com/privacy/) has the details.

## Credits

| Component | Version | License | Used for |
| --- | --- | --- | --- |
| [JetBrains Mono](https://github.com/JetBrains/JetBrainsMono) ExtraBold, from [@fontsource/jetbrains-mono](https://fontsource.org/fonts/jetbrains-mono) | 5.3.1 | OFL-1.1 | Headings and the button, self-hosted |
| [Astro](https://astro.build/) | 7.5.2 | MIT | Building the pages |
| [@astrojs/sitemap](https://docs.astro.build/en/guides/integrations-guide/sitemap/) | 3.7.8 | MIT | The sitemap |
| [Tailwind CSS](https://tailwindcss.com/) | 4.3.5 | MIT | Styles |
| [Wrangler](https://developers.cloudflare.com/workers/wrangler/) | 4.175.0 | MIT OR Apache-2.0 | Local emulator and deploys |
| [Playwright](https://playwright.dev/) | 1.65.2 | Apache-2.0 | Browser tests, and drawing the icons |
| [ESLint](https://eslint.org/) | 10.17.0 | MIT | Linting |
| [GitHub mark](https://github.com/logos) | — | GitHub’s logo terms | The link to this repository |
| [Plausible](https://plausible.io/) | hosted | AGPL-3.0 | Page counts, on our own server |

The laughing button, the icons, and the preview picture were drawn for this site by Claude.

## Deviations

Departures from the standards, each with its reason, its date, and whether it is permanent.

- §8—analytics host—the tag, the policy, and the tests use `plausible.tgwab.us`, because the host the standard names is being retired—2026-12-20—review 2027-06-20
- §11—`og:url` matches the canonical URL—on a reply link `og:url` is the link itself, because some apps fetch that address for the card and would show the home page’s; the canonical link still points home—2026-12-20—permanent
- §12—the shared API middleware—there is no API to put it in front of; the one Function sends the headers itself, from a module generated out of `public/_headers`—2026-12-20—permanent
- §15—the workerd globals test—it needs a Vitest pool this repository does not have; the browser tests run the Function on the emulator instead—2026-12-20—permanent

## License

[MIT](LICENSE). The bundled font keeps its own license, [OFL-1.1](public/fonts/OFL.txt).

© 2026 | Created with ❤️ by [Michal Ferber](https://michalferber.dev/), aka [TechGuyWithABeard](https://techguywithabeard.com/).
