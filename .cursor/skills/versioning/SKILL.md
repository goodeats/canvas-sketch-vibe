---
name: versioning
description: >-
  Decide when and how to create a new version in canvas-sketch-vibe's headless recipe engine:
  recipe schemaVersion, engine version (seed reproducibility), scene format, SQLite migrations,
  MCP/HTTP/CLI tool contracts, and renderer goldens. Use when changing recipe or scene shape,
  generation math or randomness, database tables, tool inputs/outputs, or when old drafts break.
---

# Versioning

Broken old drafts are this project's biggest recurring pain. The rule: **every stored recipe must keep loading forever, and every change to output must be explainable by a version number.**

Plan context: [`docs/plans/headless-recipe-engine.md`](../../../docs/plans/headless-recipe-engine.md) (D4, D5).

## Vocabulary: "version" means six different things

Name the one you mean. Never say just "version".

| Term | What it tracks | Where it lives |
| ---- | -------------- | -------------- |
| `schemaVersion` | Shape and meaning of a **recipe** | Integer inside every recipe JSON |
| `engineVersion` | What `generate(recipe, seed)` produces | Semver constant in the core package; saved on each roll |
| `sceneVersion` | Shape of the **scene** (generated output) | Integer inside every scene JSON |
| DB migration | SQLite tables and generated columns | Drizzle migrations in `packages/triangle-core/migrations/`, tracked in `__drizzle_migrations` |
| Tool contract | MCP / HTTP / CLI inputs and outputs | Tool schemas and descriptions |
| **Revision** | Content history of one recipe (not a version) | `recipe_revisions.revision` |

The original project's `ArtworkVersion` / branches are the **revision** concept. Keep history linear; no branches.

## Quick routing: what does my change bump?

| Change | schema | engine | scene | DB | tool | goldens |
| ------ | :----: | :----: | :---: | :-: | :--: | :-----: |
| Rename/remove a recipe field or enum value | **bump** | | | maybe¹ | | |
| Change what an omitted field defaults to | **bump** | | | | | |
| Add optional recipe field / new basis value (absence = old behavior) | — | minor | | | | add |
| Same recipe + seed now generates different items | | **major** | | | | regen |
| Change scene field name, unit, or meaning | | | **bump** | | maybe | regen |
| Add/alter a table, index, or generated column | | | | **migration** | | |
| Change a tool's input/output shape | | | | | **contract** | |
| Renderer draws the same scene differently | | | | | | regen SVG |

¹ Generated columns read JSON paths (`json_extract(recipe_json, '$.canvas.width')`). If a schema bump moves a path, the column needs a DB migration too.

## Recipe `schemaVersion`

**Think about:** every recipe ever saved, by you or an agent, in SQLite or exported JSON. They are read by every future engine.

Bump when a previously valid recipe would be **rejected** or would **mean something different**: renamed/removed fields or enum values, changed units, changed defaults for omitted fields, changed inheritance rules.

Don't bump for additive, optional changes whose absence keeps old behavior. Ask first: *can this be a new basis value or optional field instead?* That is usually the smaller change.

How:
1. Freeze the current schema file (`schema-v{n}.ts` is never edited again). Create `schema-v{n+1}.ts`.
2. Write `migrate-v{n}-to-v{n+1}.ts` as a **pure** function. Migrations chain; reads always migrate up to current at the boundary (CLI, HTTP, MCP, DB read).
3. Add fixtures under `fixtures/recipes/v{n+1}/`. **Never delete old fixture folders.**
4. The fixture test must prove every fixture of every version migrates, validates, and generates.
5. Stored revisions are immutable. Saving a migrated recipe creates a new revision.
6. Append a row to the plan's decision log.

## `engineVersion` (seed reproducibility)

**Think about:** starred rolls. A user expects to re-render a saved seed at print size and get the same piece.

Semver:
- **major**: existing recipe + seed produces a different scene. Examples: new PRNG, changed stream keys, changed draw order, a different number of random draws per item, changed size/rotation math or rounding.
- **minor**: new capability; every existing recipe + seed output is identical.
- **patch**: no output change.

Random streams are keyed per layer and design (`seed:layer0:position`, `seed:layer0:fill`). Adding draws to one stream must not shift another. If it does, that's a bug, not a major bump.

Proof: golden scenes (fixture recipe + fixed seed → scene JSON). A changed golden is either a bug or a deliberate **major** bump, with regenerated goldens in the same commit and the reason in the commit message.

A major bump also changes the images in `docs/guides/`: re-render them (`npm run guide:render`) and re-read the prose (`write-guide` skill). The guides test fails until you do.

Stored roll PNGs are never regenerated on upgrade. They are the record of what that engine produced.

### Certified engine pairs (resize re-render)

`export-roll --width` / MCP `get_roll_image` width re-generate from revision + seed only when the roll's `engineVersion` is **this engine** or an **explicit certified pair** (`CERTIFIED_ENGINE_PAIRS` in `src/engine-compatibility.ts`). No semver-range inference: `1.0.1` is not compatible with `1.1.0` just because they share a major. This gate is **interim**. PAT-83's destination is exact engine-version pinning with retained historical engines (follow-up PR); do not close that ticket on a certified-pair slice.

To certify `from` → current after a **minor** bump (output identical):

1. Before bumping, freeze scene JSON + SVG under `fixtures/engine-compat/<from>/` (seed `golden`, existing v1 recipes that existed at `from`). Do not edit those files later.
2. Set `ENGINE_VERSION` to the new value. Add `{ from, to: <new ENGINE_VERSION> }` as a **literal** pair (do not write `to: ENGINE_VERSION`, or a later bump would silently retarget).
3. Tests must prove: current `generate` artwork (scene minus `engineVersion`) and SVG are byte-identical to the frozen goldens; CLI `export-roll --width` of a roll stored at `from` matches a PNG re-rendered from the frozen scene; unverified pairs throw `UnverifiedEngineError` (MCP `isError: true` with rollId, both versions, width, and "omit width to retrieve stored PNG"); omitted/`pngWidth` still returns stored PNG bytes.

Incompatible (major) pairs stay rejected until Slice B (stored scenes or frozen generators).

## Scene `sceneVersion`

**Think about:** renderers (SVG, PNG, later Three.js) and MCP clients that read scene JSON.

Bump when a scene field is renamed or removed, or its unit or meaning changes (degrees → radians, pixels → normalized). Adding an optional field doesn't bump. Prefer keeping the scene stable and letting renderers adapt. 3D should arrive as an optional `z` (absent = 0), not a new shape.

## SQLite migrations

**Think about:** the `.sqlite` file is portable. It gets copied between machines and may be several migrations behind.

Drizzle (tech-decisions T-16). Tables are defined in `src/store/schema.ts`; migrations are generated SQL in `migrations/` and applied by `openStore()`.

How:
1. Edit `src/store/schema.ts`.
2. `npm run db:generate -w @canvas-sketch-vibe/triangle-core -- --name <kebab-name>`. Read the generated SQL; commit it with the schema change.
3. Never edit or delete a committed migration (or `migrations/meta/`). Fix mistakes with a new migration.
4. SQLite can't add a `STORED` generated column to an existing table; new generated columns on existing tables must be `VIRTUAL` (or rebuild the table in the migration).

- `openStore()` copies an existing file to `<file>.bak-<timestamp>` before applying pending migrations.
- DB migrations change **tables**, never recipe blobs. Blob changes are schema migrations (above).
- Proof: `test/store.e2e.test.ts` builds a fresh DB and asserts every table's columns match `schema.ts` (forgot `db:generate` → fails). When the second migration lands, also check in a DB file built at the first migration and test that it upgrades with its data intact.

## Tool contracts (MCP / HTTP / CLI)

**Think about:** agents and saved prompts calling tools by name and argument shape.

- Inputs accept recipes at **any** supported `schemaVersion` (migrate at the boundary). Outputs always use the current version and include `schemaVersion` / `engineVersion` so callers can tell.
- Additive optional params are free.
- Breaking a shape: change it, update **every caller in the repo** (skills, scripts, fixtures, UI) in the same PR, and record it in the decision log. There are no external consumers, so no long deprecation.
- The tool description is part of the contract. Update it with the shape.
- MCP recipe inputs advertise the current schema's JSON Schema but pass the raw JSON to `parseRecipe` (see `recipeInput` in `create-server.ts`). When a new `schemaVersion` lands, advertise the new schema; older recipes still parse because migration happens in `parseRecipe`.
- The **MCP protocol revision** (currently `2026-07-28`, via `@modelcontextprotocol/server` v2) is not our tool contract. Upgrade the SDK in its own commit; `test:mcp` pins the revision and also checks legacy-handshake clients.

## Renderer goldens

Committed SVGs for fixture scenes. If a renderer change alters goldens while scenes are unchanged, that's a renderer change only. Regenerate intentionally, and look at a PNG before and after.

## Legacy app (`sketches/*.json`)

The current editor's `SketchDocument` has no version field and is out of scope for this scheme. Its golden is `sketches/examples/default-new-sketch.json` (see the `canvas-sketch-vibe` skill). Bring old sketches forward with a one-way importer to a recipe, not by versioning `SketchDocument`.

## Where things live (`packages/triangle-core/`)

| Concern | Path |
| ------- | ---- |
| Version constants | `src/version.ts` |
| Frozen schemas | `src/recipe/schema-v{n}.ts` |
| Migration chain (boundary) | `migrations` map in `src/recipe/parse-recipe.ts` |
| Fixtures, every version | `fixtures/recipes/v{n}/*.json` |
| DB tables / migrations | `src/store/schema.ts` / `migrations/` |
| Tool contracts | CLI: `src/cli.ts`; MCP: `packages/triangle-mcp/src/create-server.ts` (names, schemas, descriptions); callers: `make-art` skill, `docs/recipes.md`, tests |
| Golden SVGs (seed `golden`) | `test/__goldens__/v{n}/*.svg`; regenerate with `npx vitest run -u` only for a deliberate bump |
| Certified engine pairs | `src/engine-compatibility.ts`; frozen proof in `fixtures/engine-compat/<from>/` |

## Before declaring done

- [ ] Routing table checked; every applicable version bumped, or a written reason why not
- [ ] Old fixtures untouched and passing; new fixtures added
- [ ] Goldens changed only with a bump or a named bug fix
- [ ] `npm run verify` passes (see the `verify` skill)
- [ ] Decision log updated if a schema, engine-major, scene, or contract change happened
