# Canvas Sketch Vibe

This repo is a local React + TypeScript sketch manager for Three.js experiments.

Sketches are stored as real JSON files in `sketches/`, and the UI lets you create, browse, duplicate, rename, edit, and delete them while previewing the result live. The original upstream `canvas-sketch` clone is still available in `reference/canvas-sketch/` for examples and documentation.

## Make art (headless recipe engine)

The newer, headless path: JSON recipe in, layered triangles out as PNG/SVG, stored in a portable SQLite file, driven from Cursor chat (MCP) or the CLI. Start with the walkthrough [Your first MVP image](docs/guides/first-mvp-image/README.md), then [`docs/recipes.md`](docs/recipes.md) for reference. Back after a break, or unsure what a word means? [`docs/glossary.md`](docs/glossary.md) explains the whole system in a minute.

```sh
nvm use && npm install
npm run triangle -- roll packages/triangle-core/fixtures/recipes/v1/green-field.json -n 4
```

In Cursor, enable the **triangle** MCP server (configured in `.cursor/mcp.json`) and ask for rolls in chat. On the hosted app, the same tools are at `POST /mcp` with `Authorization: Bearer <MCP_BEARER_TOKEN>` — see [`docs/recipes.md`](docs/recipes.md).

## Stack

- `vite` for the frontend dev server and build
- `react` and `typescript` for the UI
- `three` for rendering
- `express` for local file-backed sketch CRUD
- `sketches/*.json` as the git-tracked source of truth

## Getting Started

```sh
npm install
npm run dev
```

`npm run dev` starts:

- the React/Vite app
- the local sketch API that reads and writes files under `sketches/`

## Project Layout

```text
.
├── index.html
├── package.json
├── sketches
│   ├── bands-triangle-field.json
│   ├── burst-triangle-field.json
│   ├── scripted-starburst.json
│   ├── triangle-field-v1.json
│   └── triangle-field-v2.json
├── server
│   ├── index.ts
│   └── sketch-store.ts
├── shared
│   └── sketch.ts
├── src
│   ├── app.tsx
│   ├── api
│   │   └── sketch-api.ts
│   ├── components
│   │   ├── sketch-canvas.tsx
│   │   └── sketch-editor.tsx
│   ├── main.tsx
│   ├── sketches
│   │   └── renderers.ts
│   └── styles.css
└── reference
    └── canvas-sketch
```

## UI CRUD

### Create

Use the `New Sketch` button in the sidebar, choose a built-in sketch type, edit the form, then click `Create Sketch`.

That creates a new JSON file in `sketches/`.

### Read

Use the sidebar to navigate between sketches.

Each sketch is loaded from its file on disk and previewed in the main canvas.

### Update

Select a sketch, edit its fields in the inspector, and click `Save Changes`.

The corresponding JSON file in `sketches/` is updated in place.

### Duplicate

Select a sketch and click `Duplicate`.

That creates a new JSON file with a new id and copied content.

### Rename

Select a sketch and click `Rename`.

That renames both the sketch title and the underlying JSON filename/id.

### Delete

Select a sketch and click `Delete`.

That removes the sketch's JSON file from `sketches/`.

## Commands

```sh
npm run dev
npm run build
npm run typecheck
```

## Notes

- This app is designed for local use while you iterate in the repo.
- Built-in types now include `triangleField`, `layeredTriangleField`, `burstTriangleField`, and `bandsTriangleField`.
- The editor supports both form mode and script mode.
- Script mode can return merged params or explicit `triangles` arrays for custom layouts.
- `reference/canvas-sketch/` keeps the upstream examples and docs nearby for inspiration.
