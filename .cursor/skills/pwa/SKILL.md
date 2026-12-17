---
name: pwa
description: >-
  Understand and change the installable PWA in canvas-sketch-vibe: the web manifest,
  Home Screen head tags, the hand-written service worker, which hosts may install,
  and why start_url only changes once / is a real page. Use for PWA, Add to Home
  Screen, manifest, service worker, or Apple icon work.
---

# PWA / Home Screen

The app is installable on iPhone and Android from **traingles.com** and
**staging.traingles.com** (and from loopback while developing). "Add to Home
Screen" should give Pat the `trAIngles` name and the static Apple icon, not a
screenshot of whatever page was open. This skill explains that setup; the
host allowlist below is this app's rule, not a reusable PWA recipe.

Keep the custom worker. Do **not** add `vite-plugin-pwa`, `@vite-pwa/*`,
`@remix-pwa/*`, or Workbox — T-32 chose the small worker deliberately.

## The pieces

| Piece | Where | What it does |
| ----- | ----- | ------------ |
| Manifest | `public/manifest.webmanifest` | `name` / `short_name` `trAIngles`, `start_url` `/`, `scope` `/`, `display` `standalone`, theme colours, 192/512 + maskable icons |
| Apple icon | `public/icons/apple-touch-icon.png` | The static Home Screen icon. Do not generate or replace it as part of unrelated work |
| Head tags | `app/root.tsx` `Layout` | Manifest link, Apple icon, `apple-mobile-web-app-*`, `mobile-web-app-capable`, light/dark `theme-color`; emitted only when the root loader says `pwa` |
| Tab favicon | `shared/favicon.ts` + `app/root.tsx` | Three random triangles generated once per document load in the root loader; rendered as a `data:image/svg+xml` `rel="icon"` and kept for the life of the document |
| Host check | `shared/pwa/install-host.ts` | `isInstallableHost()` — the single source of truth for who may install |
| Service worker | `public/sw.js` | Hand-written shell cache. Registered by `src/pwa/register-pwa.tsx` only when the root loader says `pwa` |
| Cache bypass | `shared/pwa/cache-policy.ts` | `/sw.js`, `/manifest.webmanifest`, `/offline.html`, `/pwa-precache.json`, `/icons/*.png` stay network-first; the worker also bypasses `/login` and `/auth/*` |

The root loader sets `pwa: isInstallableHost(new URL(request.url).hostname)`.
Every React Router page, including `/login`, renders through `app/root.tsx`, so
the signed-out login page already gets the same tags as the signed-in app.
`server/auth/pages.ts` is only a deprecated re-export after PAT-109 — do not
copy the head tags into it. If a future separate HTML shell is introduced, copy
the same conditional tags into that shell.

## Generative tab favicon

The tab mark is generated art, not a brand PNG: `triangleFaviconSvg()` draws
three random triangles on a rounded dark canvas from the same palette the
engine uses. The root loader turns it into a `data:image/svg+xml` URI, and
`GeneratedFavicon` in `app/root.tsx` holds the first href so client-side loader
revalidation does not reshuffle the tab. A refresh or new tab gets a new mark.

Keep the generated `<link rel="icon">` separate from the PWA icons. The
192/512/maskable and Apple PNGs stay static, and there is no default `og:image`
— only share links and `/o/:slug` landings provide a real image. Page titles
and the default description/`og:*` tags come from `pageMeta()` in
`src/lib/page-meta.ts` (brand `trAIngles`, description `Generative triangle
rolls.`); share/landing routes keep their own `meta` exports.

## Which hosts may install

`traingles.com`, `staging.traingles.com`, `localhost`, `127.0.0.1`.
Never `*.fly.dev` — the `fly.dev` host is not the product URL and must not offer
install/Home Screen affordances. Add or change hosts in
`shared/pwa/install-host.ts`, not by repeating a host list in a route.

## When to change `start_url`

`start_url` is the page the installed icon opens. It is `/` now that PAT-217
made `/` a real signed-in Home dashboard. Before that, `/` redirected to
`/rolls`, so the manifest pointed at `/rolls` directly.

Change `start_url` only after the destination is a real page that renders the
app shell. Keep `scope` as `/`. Signed-out launches still land on `/login`
(the auth gate redirects), and that page has the install tags, so the installed
app keeps the right name and icon.

If someone already added the icon before `start_url` changed, iOS may keep
opening the old URL until the icon is removed and added again. That behaviour
is unverified; do not build a workaround.

## Why a tiny hand-written worker

The app needs a small app-shell/offline fallback and an explicit bypass list,
not a full offline library. `public/sw.js` is short enough to read and prove,
and its bypass rules are testable (`shared/pwa/cache-policy.test.ts`,
`e2e/service-worker.spec.ts`). Workbox and the Vite PWA plugins add a build
step and precache routes that must then be excluded; T-32 rejected that trade.
Revisit only if the worker must precache hashed JS for a real offline library.

## Rules

- Do not register the worker from `/login`. That page has no scripts, and the
  login CSP must stay unchanged. The worker already bypasses `/login` and
  `/auth/*`.
- Do not add an install button, `beforeinstallprompt`, splash screens
  (`apple-touch-startup-image`), or new icons for this. iPhone has no Install
  App prompt.
- The manifest, worker, offline page, and PWA icons are public: keep them in the
  auth gate's allowlist so they answer without a session.
- Keep the Apple icon a static file; the manifest icons are separate PNGs.
  Never point the manifest or Home Screen icon at the generated tab favicon.

## Verify

```bash
npm run dev            # open http://localhost:5173 (loopback is installable)
```

- View source on `/login` and a signed-in page: both should contain
  `rel="manifest"`, `rel="apple-touch-icon"`, and the `apple-mobile-web-app-*`
  tags. A `Host: *.fly.dev` request must not contain them.
- View source on `/lab`: title `Lab — trAIngles`, default description/`og:*`,
  and a `rel="icon"` SVG data URI with three `<polygon>`s. Refresh and confirm
  the icon changes.
- `npm run test:unit` covers `server/auth-gate.test.ts` ("emits PWA install tags
  on /login only for installable hosts") and the cache policy.
- `scripts/staging-smoke.sh` checks that `/manifest.webmanifest` is public and
  that `name` is `trAIngles` with `start_url` `/`.
- The real proof is on staging: open `https://staging.traingles.com`, Add to Home
  Screen, and confirm the name/icon (remove and re-add if an old pin is stale).
