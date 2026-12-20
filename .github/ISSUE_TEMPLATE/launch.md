---
name: Launch checklist
about: Pre-launch verification for a new TGWAB web project (DEV-STANDARDS §17)
title: "Launch: <project>"
labels: launch
---

<!-- The DEV-STANDARDS §17 checklist. This site sends no mail and has no form, so the
     lines about mail carry a note instead of a host to test. -->

- [ ] **Repo class decided before first commit**—public/private, open source/monetized (§10), stated in the README, with the version-stamped link-back and any `## Deviations`
- [ ] Astro/Tailwind build *(Pages/Astro)*; mobile-first tiers verified at 767/979/1280 (§3)
- [ ] Host live: Cloudflare Pages from `main` **in the TGWAB account** (default) or the §4-justified alternative; custom domain attached
- [ ] **Exactly one deploy path**—platform Git integration *or* a workflow deploy step, never both; both sides verified with the §4 commands; the kept path is gated by the §15 suite—an Actions deploy through its strict required `ci` check, never a rerun (§4)
- [ ] **Canonical host decided**; non-canonical 301s to it; `<project>.pages.dev` 301s to it; preview Access policy enabled (§4)
- [ ] Toolchain pinned and matching: `.nvmrc` (+ `PNPM_VERSION`) equal in repo, CI, and the Pages project (§15)
- [ ] Lockfile committed; **dependency automation configured**—`.github/dependabot.yml` or `renovate.json` with a `github-actions` entry and grouping; every workflow declares `permissions: {}` and pins each `uses:` to a 40-char SHA (§15)
- [ ] **Branch ruleset applied** via `gh api` and verified non-empty: `gh api repos/<owner>/<repo>/rules/branches/main --jq '[.[].type]'` (§4)
- [ ] Data layer per escalation order (D1 → SQLite → Postgres, justified); R2 for app objects, Wasabi for bulk, KV for config; Turnstile on every form, verified server-side
- [ ] Stripe wired if the project takes money; webhook handler in a Worker
- [ ] Mailer registration: not applicable—no mail, no contact form (§6)
- [ ] **No mail credentials in product code**—no FE token, no alias password, no SMTP config anywhere in the repo, env, or build; forms post to the mailer's `/contact/<product>`, services use `/send/<product>` with the send token (§6)
- [ ] Mail uses an HTML template (`templates/email-shell.html` or the product's own); contact-form mail matches the §6 format (sender name, `⎯` subject, Name/Email/blank/Message, Reply-To submitter, To `michal@<domain>`)
- [ ] Plausible tag in head + domain registered—**internal/LAN sites too** (§8)
- [ ] Privacy Policy, Terms of Use, DMCA (if applicable), Docs page (end-user products)
- [ ] Footer credit exact (❤️, links, **build-time year**); Octocat header + footer → repo (Class A only)
- [ ] **No `mailto:` in built output** except `security.txt`; visible addresses are plain text **with Cloudflare Email Address Obfuscation on for the zone** (§1)
- [ ] Product card added to michalferber.dev (status badge, GitHub + Visit, series tag)
- [ ] Claude-made logo/favicon; favicon = brand icon; icons via vscode-icons → dashboardicons → icons8, self-hosted
- [ ] JetBrains Mono headings, self-hosted woff2, zero Google Fonts; no runtime CDNs (Plausible excepted)
- [ ] Trust badges on product sites; theme defaults to `prefers-color-scheme`, the header toggle overrides and persists, and both modes pass the §14 contrast check
- [ ] SEO kit complete: unique title/description per page, absolute self-referential canonical from `Astro.site`, OG/Twitter/JSON-LD, Claude-built og.png (1200×630)
- [ ] Plumbing files live and 200 on the canonical host: **/sitemap-index.xml** (generated), robots.txt, ads.txt, llms.txt, .well-known/security.txt (`text/plain; charset=utf-8`, `Expires` set at copy time), site.webmanifest + icon-192/512/512-maskable, favicon.ico, 404.html
- [ ] **The four curls pass**—canonical 200 no `x-robots-tag`; non-canonical 301; `pages.dev` 301 to the canonical host; `/sitemap-index.xml` 200 and matching the robots.txt pointer (§11)
- [ ] Sitemap-index submitted to GSC + Bing under the **canonical-host property only**; Core Web Vitals green
- [ ] `_headers` (or server equivalent) strict CSP per §12; the `/at/*` Function sends the same headers (no API here, so no API middleware); `_routes.json` scoping Function invocation
- [ ] All built JS eval-free—`scripts/no-eval.sh` green in CI (§2)
- [ ] **DNS verified with `dig`** (§13)—paste the output in the PR:
  - [ ] CAA: a single apex `iodef` record, plus any explicit §13 CA pin—the list is never hand-written; `dig` (never the dashboard or API) shows Cloudflare's auto-added `issue`/`issuewild` set
  - [ ] DNSSEC: `dig +short DS <domain>` returns a record
  - [ ] SPF: `v=spf1 include:spf.forwardemail.net -all`, plus at most a README-documented, DKIM-authenticated second `include:`; never `a`/`mx`/`ptr`; lookups recounted, ≤10
  - [ ] DKIM: selector resolves **and** is recorded in the README **and** in `REGISTRY.md`'s DKIM table
  - [ ] `forward-email-site-verification` TXT + `fe-bounces` CNAME present
  - [ ] `_dmarc`: `adkim=s aspf=s`, **no `pct`**, **with a `rua`**—the central house mailbox, listed first (§13)
  - [ ] `_mta-sts` TXT + policy URL returns 200 `text/plain`
  - [ ] `_smtp._tls` TXT present
  - [ ] *(non-mailing domain instead: null MX + `v=spf1 -all` + `p=reject`)*
- [ ] Zone HSTS on (12 months, subdomains); `preload` only if every subdomain is HTTPS-only (§12)
- [ ] **Endpoints registered in Gatus**—YAML committed, tier decided, visible on the status page (§15)
- [ ] **Every scheduled job registered with muster** (§15)
- [ ] A11y pass (§14)—accessible names, 44×44 targets, reduced-motion, focus rings
- [ ] **Licence state matches the class** (§10): Class A public + `LICENSE` MIT with per-component notices · Class B **private, no `LICENSE` file, all rights reserved** · Class C public MIT on GH Pages
- [ ] About + Topics set via `gh repo edit` (last topic: `techguywithabeard`); README Credits table complete
- [ ] CI green; harness green under real CSP with zero `securitypolicyviolation` events
- [ ] **Changelog entry written** in the `TGWAB/changelogs` repo **and the session scratchpad destroyed** (§18)
