# bahahaha.com

bahahaha.com is a fast, mobile-first, static reply link for absurd takes, bad quotes, and delusional sales pitches. Send someone a deadpan URL, and the page announces that someone is laughing at the thing they just said.

The site is plain HTML, CSS, and JavaScript. There is no framework, no build step, no analytics, no cookies, and no third-party requests. Laughs are synthesized in the browser with the Web Audio API.

## How `/at/<slug>` links work

The home page at `/` shows the headline “Someone is laughing at this.” above a large laugh button.

A reply link uses a path slug:

```text
https://bahahaha.com/at/your-crypto-pitch
```

That URL displays:

```text
Someone is laughing at your crypto pitch.
```

Hyphens and underscores become spaces, and URL-encoded text is decoded before it is shown. The page writes the phrase with safe text APIs only, so markup in a slug is treated as text. Very long slugs are truncated so the headline still fits on a phone screen.

If a host cannot serve path routes, the same phrase also works as a query fallback:

```text
https://bahahaha.com/?at=your%20crypto%20pitch
```

The “Pass the laugh along” section builds a slug from whatever you type, previews the reply URL, and copies or shares it.

## Laugh button

Each tap escalates through five laugh tiers:

1. Polite Corporate Chuckle
2. Genuine Snort
3. Sitcom Studio Laugh
4. Unhinged Cackle
5. Full Supervillain Monologue Laugh

The current tier caption appears under the button. Motion respects `prefers-reduced-motion`, and supported phones receive a short vibration. A mute toggle sits in the top bar.

## Run locally

From the repository root, start any static file server. For path routing such as `/at/your-crypto-pitch`, use a server that falls back to `index.html`:

```bash
npx --yes serve -s .
```

Then open `http://localhost:3000/`, `http://localhost:3000/at/your-crypto-pitch`, or `http://localhost:3000/?at=your%20crypto%20pitch`.

A plain `python3 -m http.server` is enough for `/` and the query fallback. Deep `/at/<slug>` links need the SPA fallback described below.

## Deploy

### Cloudflare Pages

1. Connect the `MichalAFerber/bahahaha.com` repository.
2. Leave the build command empty.
3. Set the output directory to `/` or `.`.
4. Deploy.

Cloudflare Pages reads `_redirects`, which rewrites `/at/*` to `index.html` with a `200` status so deep links work without a server.

### GitHub Pages

1. In the repository settings, open **Pages**.
2. Set the source to deploy from the `main` branch and the `/` root.
3. Save.

GitHub Pages serves `404.html` for unknown paths. That file contains the same app as `index.html`, so a visit to `/at/your-crypto-pitch` still renders the laugh page. The included `.nojekyll` file keeps GitHub Pages from treating the site as a Jekyll project.

## Privacy

bahahaha.com does not load Google Fonts, CDNs, analytics scripts, or other third-party resources. It does not set cookies. The page uses system font stacks and local assets only.

## License

This project is MIT licensed. See [LICENSE](LICENSE).

© 2026 | Created with ❤️ by Michal Ferber, aka TechGuyWithABeard
