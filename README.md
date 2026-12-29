# Canvas Sketch Vibe

Canvas Sketch Vibe is a public toolkit for creating generative triangle art. It includes two ways to make art:

1. **Headless recipe engine** — JSON recipe in, layered triangles out as PNG/SVG (and optional plot SVG), stored in SQLite, driven by CLI or MCP.
2. **Local editor** — React + Express app over `sketches/*.json` with a Three.js preview (the original workflow; still useful, not the long-term product core).

Hosted app: [https://traingles.com](https://traingles.com) (staging: [https://staging.traingles.com](https://staging.traingles.com); spelling is intentional).

## Quick start

Node 24 (`.nvmrc`):

```sh
nvm use
npm install
npm run dev
```

Open [http://localhost:5173](http://localhost:5173). Useful routes: `/`, `/login`, `/dashboard`, `/lab`, `/rolls`, `/batches`, `/saved-designs`, `/artworks`, `/collections`, `/shares`, `/offers`, `/publications`, `/campaigns`, `/prompts`, `/templates`, `/generate`, `/docs`, `/guides`, `/guides/first-image`, `/new`.

Optional local settings live in `.env` (copy from [`.env.example`](.env.example)). Documented names only — for example `HF_TOKEN`, `SESSION_SECRET`, `MCP_BEARER_TOKEN`, `DEEPSEEK_API_KEY` (optional, for `draft_recipe`). Never commit values, `.env.*` overrides, `*.pem`, or `*.key`.

## Make art with the recipe engine

```sh
npm run triangle -- roll packages/triangle-core/fixtures/recipes/v1/green-field.json -n 4
```

Walkthrough: [Make your first image in Lab](docs/guides/first-image/README.md). Field reference: [`docs/recipes.md`](docs/recipes.md). Terms: [`docs/glossary.md`](docs/glossary.md).

In Cursor, enable the **triangle** MCP server from `.cursor/mcp.json` and ask for rolls in chat. Hosted Streamable HTTP is `POST /mcp` with `Authorization: Bearer` using the `MCP_BEARER_TOKEN` setting — details in [`docs/recipes.md`](docs/recipes.md) and [`docs/web/mcp.md`](docs/web/mcp.md).

## Stack

- React Router v7 (`app/routes.ts`) hosted by Express
- Vite in development; `react-router build` for production
- React + TypeScript UI; Three.js sketch preview
- Express for sketch/recipe APIs, `/mcp`, GitHub OAuth, and the UI handler
- `packages/triangle-core` recipe engine + SQLite store; `packages/triangle-mcp` MCP server

## Commands

```sh
npm run dev       # Express + Vite + React Router (http://localhost:5173)
npm run verify    # structure + lint + typecheck + unit + core + MCP tests
npm run build     # production client + server bundles
npm run test:e2e  # Playwright
npm run mcp       # triangle MCP server on stdio
```

## Docs

| Doc | What it covers |
| --- | -------------- |
| [docs/user-guide.md](docs/user-guide.md) | Using the app (rolls, Lab, studio) |
| [docs/guides/](docs/guides/README.md) | Tutorials with real rendered images |
| [docs/recipes.md](docs/recipes.md) | Recipe / CLI / MCP reference |
| [docs/glossary.md](docs/glossary.md) | Shared vocabulary |
| [docs/shipping.md](docs/shipping.md) | Branch flow (`dev` → `main`) |
| [CONTRIBUTING.md](CONTRIBUTING.md) | How to contribute |
| [SECURITY.md](SECURITY.md) | How to report vulnerabilities |

## License

The source code is [MIT licensed](LICENSE). Artwork, rolls, and generated SVG/PNG outputs are © 2026 Pat Needham, all rights reserved, and are not covered by MIT — see [LICENSE-ART.md](LICENSE-ART.md).
