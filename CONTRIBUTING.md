# Contributing

Thanks for taking an interest in [goodeats/canvas-sketch-vibe](https://github.com/goodeats/canvas-sketch-vibe). This short guide is enough to run the app and land a change against the default branch.

## Default branch

Work from `dev`. Open every pull request **into `dev`**. `main` is for release PRs from `dev` only.

```sh
git switch dev
git pull origin dev
git switch -c your-topic-branch
```

## Setup

Node 24 (see `.nvmrc`):

```sh
nvm use
npm install
cp .env.example .env   # optional; fill setting names locally, never commit values
npm run dev
```

The app listens at [http://localhost:5173](http://localhost:5173). Express hosts Vite (HMR), the React Router UI, and the API.

### Fresh Linux install notes

- Native modules (`@resvg/resvg-js`, `better-sqlite3`) ship **prebuilt** binaries (see `docs/tech-decisions.md` T-18). Prefer Node 24 matching your CPU/libc so npm does not try to compile them.
- If `npm ci` still tries to rebuild `better-sqlite3` and fails looking for `make` / build tools, use the same approach as the Docker image: `npm ci --ignore-scripts`, then run the repo `postinstall` (`npm run postinstall`) and allow only the scripts named in `package.json` `allowScripts` (`esbuild`, `msw`). Do not patch `node_modules`.
- A PostHog project token is optional locally. Leave `VITE_PUBLIC_POSTHOG_PROJECT_TOKEN` empty to disable browser analytics; the client warns and hydrates without throwing.

### Useful local routes

These paths are real (no `?view=` query params):

| Path | What it is |
| ---- | ---------- |
| `/` | Home / signed-in shell |
| `/lab` | Recipe Lab (make and preview rolls) |
| `/rolls` | Saved roll feed |
| `/rolls/starred` | Starred rolls |
| `/docs` | In-app docs index |
| `/docs/getting-started` | Getting started |
| `/guides` | Guide index |
| `/guides/first-image` | First-image walkthrough |
| `/new` | Legacy sketch editor “new” |
| `/sketches/:sketchId` | Legacy sketch editor |
| `/templates` | Templates |
| `/prompts` | Prompt workspace |
| `/artworks` | Studio artworks |
| `/collections` | Studio collections |
| `/offers` | Studio offers |
| `/saved-designs` | Named palette library (Saved designs) |
| `/saved-designs/:id` | One saved palette |
| `/shares` | Published share links |
| `/s/:slug` | Public unlisted share page |

Hosted: [https://traingles.com](https://traingles.com) (staging: [https://staging.traingles.com](https://staging.traingles.com)). Spelling is intentional.

## Checks before you push

```sh
npm run verify   # structure + lint + typecheck + unit + recipe-core + MCP tests
npm run build    # React Router client + server build (CI also runs this)
```

Optional when you touch those areas:

```sh
npm run test:e2e        # Playwright
npm run test:stories    # Storybook stories in Chromium
npm run triangle -- roll packages/triangle-core/fixtures/recipes/v1/green-field.json -n 3
```

## Pull requests

- Prefer one coherent change per PR.
- Use the repository PR template. Link the Linear issue when there is one (`Fixes PAT-xxx`).
- Do not commit `.env`, `.env.*` (except the tracked `.env.example`), `*.pem`, or `*.key`.
- Do not put secret values in the PR body. Setting names only.
- Keep token-minting and credential rotation out of public docs and chat; see [SECURITY.md](SECURITY.md).

## Docs map

| Doc | Use it for |
| --- | ---------- |
| [README.md](README.md) | Project overview and quick start |
| [docs/glossary.md](docs/glossary.md) | Recipe / roll / seed vocabulary |
| [docs/recipes.md](docs/recipes.md) | Recipe engine reference |
| [docs/guides/first-image/](docs/guides/first-image/README.md) | End-to-end make-an-image walkthrough |
| [docs/shipping.md](docs/shipping.md) | Branch flow (`dev` → `main`) |
| [docs/local-test-selection.md](docs/local-test-selection.md) | Targeted test runs vs full verify, fallback rules |
| [SECURITY.md](SECURITY.md) | Vulnerability reporting |

Agent-oriented detail lives in `AGENTS.md` and `.cursor/skills/`; humans can ignore those unless they are pairing with an agent.
