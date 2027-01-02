---
name: canvas-sketch-vibe
description: >-
  Orient to the canvas-sketch-vibe repo after time away, maintain architecture/docs/skills
  in sync, follow shadcn UI conventions, and extend the generative-art canvas pipeline.
  Use when working in this project, returning after a break, adding features, fixing preview
  or API issues, improving docs, or building image-to-triangle generative art demos.
---

# Canvas Sketch Vibe

Local React + TypeScript app for browsing, editing, and previewing generative art sketches stored as JSON under `sketches/`. The product goal is to **demonstrate art through code** — e.g. sampling image pixels into randomly rotated equilateral triangles on a canvas.

## Return-to-project checklist

Run at the start of a session (especially after weeks away):

```
- [ ] Read docs/glossary.md (one-minute version; which app am I in?)
- [ ] npm install (if deps may have changed)
- [ ] npm run typecheck
- [ ] npm run dev — confirm Express listens on http://localhost:5173
- [ ] Open http://localhost:5173 — pick a sketch, toggle Focus/Board preview
- [ ] Skim git status and recent commits for drift
- [ ] Read .cursor/skills/ — update skills if architecture changed
- [ ] Offer product review (see product-review skill) if direction feels stale
```

If anything fails, fix boot/type errors before feature work.

## Architecture (quick map)

| Layer | Location | Role |
|-------|----------|------|
| Sketch files | `sketches/*.json` | Git-tracked source of truth |
| Shared model | `shared/sketch/` | Types, Zod schemas, constants, defaults |
| Server | `server/` | Express CRUD → read/write JSON files |
| Sketches | `src/features/sketches/` | API, draft hooks, `SketchWorkspace` (mode: list/new/edit) |
| Generation | `src/features/generation/` | `PromptWorkspace`, HF proxy client (`/prompts`) |
| Templates | `src/features/templates/`, `shared/templates/` | `TemplateWorkspace`, draw-step preview. Built-ins are read-only constants; user templates are `templates/my/*.json` under `DATA_DIR` via `templateService`. A sketch started from one stores its own `params.templateDocument`, which wins over `templateExampleId` (`shared/sketch/template-conversion.ts`) |
| Routes | `app/routes.ts` + `src/routes/` | Explicit React Router v7 config (`route`/`layout`/`index`/`prefix`); pathless `_app`/`_auth`; loaders/actions; Express hosts the handler |
| Editor | `src/features/editor/` | Form + script inspector |
| Lab | `src/features/lab/` | `/lab` canvas editor; `lab-controls.tsx` shell + `controls/` design groups. `use-lab-preview.ts` renders up to 20,000 items as inline SVG (or server SVG for image recipes) and above that fetches a debounced server PNG from `/api/lab/export` (max 1080 px wide) into the same `LabStage`/`PanZoomCanvas`. Use `InspectorSection`, `PairedField`, and `StackedDesignFields` / `DesignStackList` for stackable design lists (engine 2.11.0+ paints, 2.12.0+ other designs). Keep `data-lab-path` targets so the find-a-control command palette (Cmd/Ctrl-K) can reach them. Document chords live in `lab-hotkeys.ts` (`defineAppHotkeys` + `HotkeysProvider` in `app/root.tsx`); register with `useHotkey(appHotkeys['lab.*'], …)` via `use-lab-document-hotkeys.ts` (undo/redo, copy, duplicate, export, palette). Paste listens to the native `window` `paste` event (never `navigator.clipboard.readText()` on Mod+V or menu open); the layer menu Paste uses the in-session copy buffer before falling back to `readText`. |
| Preview | `src/features/preview/` | Three.js scene, script eval, Focus/Board views |
| Docs | `src/features/docs/` | In-app `/docs/*` + `/guides/*`: allowlist, nav manifest, section sidebar, prev/next, sticky/wide TOC + phone "On this page", Markdown (one-nav / one-controls: `responsive-route`) |
| UI shell | `src/registry/radix-nova/blocks/sketch-workspace/` | Workspace layout blocks |
| Primitives | `src/components/ui/` | shadcn/radix-nova components |

Deep dive: [architecture.md](architecture.md). API details: [api.md](api.md).

## Data flow

1. User edits draft in inspector → `SketchDocument` in React state.
2. Preview calls `resolveSketch()` → merges script results when `editorMode === 'script'`.
3. `mountSketch()` in `triangle-scene.ts` builds Three.js meshes from params or explicit `triangles[]` (`src/features/preview/runtime/triangle-scene.ts`).
4. Save → route `action` (`intent=save`) → `sketchService.updateSketch` → `sketches/{id}.json`. Uploads use the `/api/sketches` React Router resource routes.

## File naming

- **Filenames** under `src/`, `shared/`, and `server/` are **kebab-case** (`triangle-scene.ts`, `sketch-editor.tsx`).
- **Exports** stay PascalCase / camelCase (`SketchEditor`, `useSketchDraft`).
- Enforced for agents via `.cursor/rules/file-naming.mdc` (`alwaysApply`).
- Do not rename JSON keys or sketch field names to match.

## shadcn / UI conventions

- Style: **radix-nova** (`components.json`). Add primitives via shadcn CLI, not hand-rolled copies.
- Tokens, density (`comfortable` / `compact` / `touch`), and grouping (`SectionHeader`, `FieldRow`, `ControlGroup`, `Card` hairline) are in [`docs/design-system.md`](../../../docs/design-system.md). Signed-in pages use `LibraryLayout` or `EditorLayout` (see `responsive-route`). Lab and the sketch/prompt/template workspaces share `EditorLayout`; Lab stays a separate route. Do not invent a new shell; `lab-sidebar` is the older name for `app-shell`.
- Import paths: `@/components/ui/*`, `@/lib/utils`, `@/hooks/*`.
- Workspace-specific UI lives in `src/registry/radix-nova/blocks/sketch-workspace/components/`.
- Sketch composition: route modules (`src/routes/new.tsx`, etc.) load sketches in a `loader`, save via `action`s, and pass mode + loader data into `SketchWorkspace`; keep business logic in `src/features/`.
- Prefer existing primitives (`Button`, `Dialog`, `Card`, `RadioGroup`, `Sidebar`) before new patterns.
- After adding a UI primitive: run `npm run typecheck`, verify in dev, update `docs/user-guide.md` if user-facing.

## Art direction: image → equilateral triangles

The signature aesthetic: **sample colors from a source image, place equilateral triangles on a grid or scatter layout, randomize rotation**, optional outlines.

| Approach | Status |
|----------|--------|
| **Parametric pixel sampling (`imageTriangleMosaic`)** | **Shipped** — layer `sourceImages[]`, inspector Image panel, compression, `buildColorGrid`, examples in `sketches/examples/` |
| **Three.js (current default preview)** | Depth, fog, motion for abstract scatter types; mosaic uses same pipeline with flat colors from sampling |
| **2D export (`canvas2d-export.ts`)** | PNG export path exists; Phase 7 verifies color parity with Focus preview |

Implementation map:
- Shared: `shared/sketch/image-sample.ts`, `image-fit.ts`, `frame.ts`, `fillColor`/`strokeColor` `pixel` basis
- Runtime: `src/features/preview/runtime/layer-image-sample.ts`, `resolve-triangle-specs.ts`
- Assets: `server/` upload routes, `sketches/assets/{sketchId}/`
- Inspector: `layer-image-panel.tsx` (Phase 5)
- Upload/compression/multi-image: `.cursor/skills/image-upload/SKILL.md`

Roadmap: `docs/plans/image-sampling-roadmap.md` (Phases 0–7 complete). Upload backlog: `.cursor/skills/image-upload/roadmap.md`.

## Direction: headless recipe engine (spike)

Planned rethink: pure JSON recipe → scene engine, SQLite storage, MCP + CLI, thin UI, built **alongside** the current app. Decisions, lessons from [goodeats/epic-pppaaattt](https://github.com/goodeats/epic-pppaaattt), inspiration images, and the first-slice checklist live in [`docs/plans/headless-recipe-engine.md`](../../../docs/plans/headless-recipe-engine.md). Remaining upstream notes: [`docs/reference-inspiration.md`](../../../docs/reference-inspiration.md). Read the plan before working on recipes, versioning, storage, MCP, or headless rendering, and append to its decision log when direction changes. Task routing, subagent use, and the done gate live in root `AGENTS.md`. Version bumps follow the `versioning` skill.

## Meta-maintenance duty

When making non-trivial changes, ask: **what else should move with this?**

| Change type | Also update |
|-------------|-------------|
| New sketch type | `shared/sketch/constants.ts`, schemas, defaults, renderer, sample JSON, user-guide |
| API route/shape | `server/routes/`, Zod schemas, client in `src/features/*/api/`, [api.md](api.md) |
| New page / external API | `.cursor/skills/add-route-page-api/SKILL.md` |
| New signed-in page, phone shell, panels | `.cursor/skills/responsive-route/SKILL.md` |
| PWA, Home Screen install, manifest, service worker | `.cursor/skills/pwa/SKILL.md` |
| Post-merge branch cleanup | `.cursor/skills/post-merge-cleanup/SKILL.md` |
| Preview behavior | `docs/user-guide.md`, e2e in `e2e/` if stable |
| Image upload / assets / compression | `.cursor/skills/image-upload/SKILL.md` |
| Inspector / design controls from pppaaattt | `.cursor/skills/port-pppaaattt-design-controls/SKILL.md` |
| Architecture shift | [architecture.md](architecture.md), README stack section |
| Hosted Sentry / exception capture | [`docs/ops-sentry.md`](../../../docs/ops-sentry.md) |
| Hosted PostHog / product analytics | [`docs/plans/deployment.md`](../../../docs/plans/deployment.md) (build-args + Fly `POSTHOG_API_KEY`; `shared/posthog/environment.ts`); Studio funnel: `shared/posthog/funnel.ts`, public `GET /go/:publicationId`, `server/posthog.ts` (`storefront_click_out` / `order_logged`) |
| Public offer landings | `/o/:slug` + `/o/:slug/image.png` (`src/routes/o.$slug.tsx`); types in `shared/studio/landings.ts`; auth-gate GET/HEAD `/o`; CTA via `/go` |
| Hosted monitoring / incident-fix PRs | [`docs/plans/self-healing.md`](../../../docs/plans/self-healing.md) |
| Repeated agent mistakes | Relevant `.cursor/skills/*/SKILL.md` |

Propose doc/skill updates in the same PR or session — do not leave silent drift.

## Commands

```bash
npm run dev          # Express + Vite middleware + React Router (http://localhost:5173)
npm run verify       # required before calling work done (structure + typecheck + unit)
npm run typecheck
npm run test:e2e     # Playwright
npm run sync:default-new-sketch  # refresh golden /new JSON from buildSketchDraft
npm run registry:build  # shadcn registry
```

## Maintaining `/new` defaults

When editing `shared/sketch/defaults.ts` for **triangleField** or **`buildSketchDraft`** (what `/new` and `createEmptyDraft()` use):

1. Apply the code change
2. **`npm run sync:default-new-sketch`** and commit `sketches/examples/default-new-sketch.json`
3. **`npm run test:unit`** — `default-new-sketch.test.ts` prints the sync command if the golden file is stale

Reference file: `sketches/examples/default-new-sketch.json` (not `triangle-field-v1` / `v2`).

## Experimental mindset

This repo welcomes trying new renderers, sketch types, and preview modes. When experimenting:
- Duplicate an existing sketch JSON rather than mutating shared examples.
- Prefer feature flags or new `sketchTypes` entries over breaking existing types.
- Record non-obvious decisions in skill reference files or README Notes.
