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
| `engineVersion` | What `generate(recipe, seed)` produces | Semver constant in the core package; pinned on each revision and roll |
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
1. Freeze the current live schema module set (`schema-v{n}.ts` and its `schema-*.ts` subschemas under `recipe/` are never edited again). Create `schema-v{n+1}.ts` (and new subschemas as needed).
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

### Exact engine pinning (PAT-83)

Every saved **revision** and **roll** stores an exact engine SemVer (`recipe_revisions.engine_version`, `rolls.engine_version`). That pin is distinct from recipe `schemaVersion`. A minor/patch bump or an unchanged schema never repins existing artwork.

`packages/triangle-core/src/engines/` keeps a **frozen implementation per released SemVer**, including that version's RNG stream construction (`rng-v{x}-{y}-{z}.ts`) and SVG renderer (`svg-v{x}-{y}-{z}.ts`). `generate(recipe, seed, engineVersion?)` dispatches to that exact file (`src/engines.ts`). `renderSvg(scene)` dispatches on `scene.engineVersion`. Default generate pin is this build's `ENGINE_VERSION`. A frozen per-major generator alone is not enough — `1.0.0`, `1.1.0`, `1.2.0`, `1.3.0`, `1.4.0`, `1.5.0`, `1.6.0`, `1.7.0`, `2.0.0`, `2.1.0`, `2.2.0`, `2.3.0`, `2.4.0`, `2.5.0`, `2.6.0`, `2.7.0`, `2.8.0`, `2.9.0`, `2.10.0`, `2.11.0`, `2.12.0`, and `2.13.0` are separate files. Historical engines must not import live `random.ts` or `src/render/`. Engines 1.4.0–2.2.0 import the frozen PNG decoder `png-v1-4-0.ts` (base64-length cap); 2.3.0+ uses the live decoded-byte cap. 2.5.0 freezes the fields evaluator as `field-v2-5-0.ts`, and later minors copy it (`field-v2-6-0.ts`, `field-v2-7-0.ts`, `field-v2-8-0.ts`, `field-v2-9-0.ts`, `field-v2-10-0.ts`, `field-v2-11-0.ts`, `field-v2-12-0.ts`), so editing live `src/fields/` needs a new engine version.

PNG rasterization (`renderPng`, `@resvg/resvg-js`) is **not** frozen per engine. Historical identity is scene JSON + SVG text. PNG tests prove this lockfile's rasterizer applied to that SVG. Bumping resvg may change PNG bytes without an engine bump.

The 200k total-triangle budget is engine policy for **1.2.0 and later** (the `item-budget` row in `ENGINE_FEATURE_GATES` / `assertEngineFeatureGates` on generate and save/upgrade; CLI/MCP `validateRecipe` still calls `assertItemBudget` directly). `parseRecipe` stays cap-free so a historically valid 1000×1000 grid pinned to 1.0.0 or 1.1.0 still loads, rolls, and resizes. Do not put that sum in `recipeV1.superRefine` — the revision store parses stored JSON through the current parser before dispatching on the pin. Add a future pin-gated capability as one `ENGINE_FEATURE_GATES` row (feature → minimum → checker), not a new `assert*ForEngine` helper plus scattered call sites.

Recipe JSON is portable and does **not** contain `engineVersion`. The pin lives on the stored revision/roll. `export` then `save` on another host pins that host's current engine. `schemaVersion` defaults for omitted fields are frozen in the live `schema-v{n}.ts` module set and `fixtures/schemas/v{n}/applied-defaults.json`; changing them is a schema bump, not an engine bump.

Existing DBs that predate `recipe_revisions.engine_version` are backfilled under the invariant that **#70 is not deployed** (#71 supersedes it; merge order is #69 then #71). A pre-pinning revision is `1.0.0` only if it has no 1.1.0-only features (`match-stroke`) and every roll (if any) is `1.0.0`. `match-stroke` with every roll (if any) `1.1.0` is `1.1.0`. Any 1.1.0 rolls on a non-match-stroke revision, unanimous unavailable roll engines, or mixed evidence stay `unresolved`. Generate/roll of `unresolved` errors until an explicit `upgrade`.

If the pin is not in `RELEASED_ENGINE_VERSIONS`, throw `MissingEngineError` naming the missing version. Never run current/latest, a same-major version, or a former certified pair instead. Resize (`export-roll --width`, MCP `get_roll_image` width) uses the **roll's** pin; omitted width or `pngWidth` returns the stored PNG bytes unchanged. Resize errors include roll id, stored/current versions, requested width, and the omit-width recovery hint (MCP `isError: true`, not a protocol error).

Upgrading is explicit and opt-in (`upgrade` / `upgrade-roll`, MCP `upgrade_recipe` / `upgrade_roll`). It copies onto a **new** revision and any new rolls at the target pin. Original revision, roll, seed, pin, and PNG stay unchanged. Read, export, schema migration, deploy, and new features must not silently upgrade.

When shipping a new engine version:

1. Leave existing `src/engines/v*.ts`, `rng-v*.ts`, `svg-v*.ts`, `color-v*.ts`, and `image-v*.ts` files frozen. Scaffold the next minor with `npm run scaffold:engine -- <semver>` (implementation: `packages/triangle-core/scripts/scaffold-engine.ts`). It copies the previous minor's frozen files (`v*`, `rng-v*`, `svg-v*`, and versioned helpers such as `field-v*`, `color-v*`, `image-v*`, `png-v*`), stamps the new SemVer only in those **new** files (do not import live `ENGINE_VERSION`), registers literal keys in `releasedEngines` / `releasedSvgs` (`src/engines.ts`), appends a metadata stub to `src/engine-info.ts`, sets `ENGINE_VERSION`, and optionally stubs the newest-first row in [`docs/web/releases.md`](../../../docs/web/releases.md). Never DRY frozen engines into shared live modules and never re-export live `random.ts` / `src/render/`. Use `--dry-run` to print the plan; the script refuses to overwrite an existing version. Feature edits belong in the new files after scaffolding. `pr-guard` fails a PR into `dev` that modifies, deletes, or renames an older frozen engine file. The exceptions are an **additive** throw whose message contains `does not support` (plus the `if` / `case` / braces around it) and the one-way PAT-118 PNG import retarget (removed `../image/png-data-uri.js`, added `./png-v1-4-0.js`; the reverse fails). Put that `if` *before* the existing statement so the old line stays and TypeScript narrows the union. Rewriting an existing line, as 1.6.0 did for `line.width`, does not pass. Existing goldens and fixtures stay byte-for-byte; add new files.
2. Confirm the registries after scaffold: literal keys in `releasedEngines` and `releasedSvgs` in `src/engines.ts`, the browser-safe list in `src/engine-info.ts` (`test/engine-info.test.ts` fails on drift), and `ENGINE_VERSION`. Do not retarget an old key.
3. Complete the title, summary, UTC landing date, and gate ids in `src/engine-info.ts`. Mirror the title, date, and summary under **Engine and library** in [`docs/web/releases.md`](../../../docs/web/releases.md) using a version-only heading (`### x.y.z`) for a stable anchor. Run `npm run sync:doc-markdown`. The engine metadata and releases tests check both registries and the Markdown.
4. Historical goldens must still pass through the dispatcher: `fixtures/engine-compat/<old>/` (scene JSON + SVG), `fixtures/engines/<old>/historical-matrix.json` (all fill/stroke bases, rotations, multiple seeds/sizes, non-square), and `fixtures/engines/<old>/rng-vectors.json`. Record provenance (`sourceCommit`, runtime) on those fixtures. CLI and MCP resize of a historically pinned roll must match a PNG rendered from that frozen scene. Distinguish exact scene/SVG identity from PNG rasterizer fidelity. The scaffold prints a reminder — new goldens belong to the feature ticket, not the scaffold commit.
5. `schemaVersion` stays on its own track. Migrating a recipe still creates a new revision; it does not rewrite historical pins.

A major bump (same recipe + seed, different scene) still re-renders guide images. It does not edit an existing file under `test/__goldens__/` or `fixtures/` (`pr-guard`); add a new fixture and golden for the new behavior and leave the old pair byte-identical. Old engines keep their historical goldens.

**Frozen snapshots stay the default (T-29; PAT-347).** Do not collapse, DRY, or delete historical engine files, compat fixtures, or goldens to reduce duplication. A future-only alternative (drop or stop freezing snapshots and let newer code handle old pins) is deferred and needs Pat's call plus the pinned recipe + seed compatibility evidence in `docs/tech-decisions.md` (T-29): stored pin inventory, exact scene JSON + SVG comparison across every released version, real stored revisions/rolls, a mismatch policy, and a measured cost. No implementation is authorized.

## Scene `sceneVersion`

**Think about:** renderers (SVG, PNG, later Three.js) and MCP clients that read scene JSON.

Bump when a scene field is renamed or removed, or its unit or meaning changes (degrees → radians, pixels → normalized). Adding an optional field doesn't bump. Prefer keeping the scene stable and letting renderers adapt. 3D should arrive as an optional `z` (absent = 0), not a new shape.

## SQLite migrations

**Think about:** the `.sqlite` file is portable. It gets copied between machines and may be several migrations behind.

Drizzle (tech-decisions T-16). Recipe/roll tables live in `packages/triangle-core/src/store/schema.ts`; Studio/auth/share/saved-design tables live in `server/persistence/schema.ts` (PAT-245). Migrations are generated SQL in `packages/triangle-core/migrations/` and applied by `openMigratedSqlite()` / `openStore()` / `openAppStore()`.

How:
1. Edit the matching schema file (recipe/roll vs hosted app).
2. `npm run db:generate -w @canvas-sketch-vibe/triangle-core -- --name <kebab-name>` (drizzle.config points at both schema paths; `out` stays `./migrations`). Read the generated SQL; commit it with the schema change.
3. Never edit or delete a committed migration (or `migrations/meta/`). Fix mistakes with a new migration.
4. SQLite can't add a `STORED` generated column to an existing table; new generated columns on existing tables must be `VIRTUAL` (or rebuild the table in the migration).

- `openMigratedSqlite()` copies an existing file to `<file>.bak-<timestamp>` before applying pending migrations.
- DB migrations change **tables**, never recipe blobs. Blob changes are schema migrations (above).
- Proof: `test/store.e2e.test.ts` builds a fresh DB and asserts every table's columns match both schema files (forgot `db:generate` → fails). When the second migration lands, also check in a DB file built at the first migration and test that it upgrades with its data intact.
- Journal `idx` values must be unique and sequential (`check:structure`). Two open PRs must not both add `0002_*`. After the earlier PR merges, merge `origin/dev` and renumber, then rebuild `migrations/meta/` snapshots so both SQL files survive (`prevId` chained). Current chain: `0002_oauth-attempts` (#69) then `0003_revision-engine-version` (#71). Do not force-push.

## Tool contracts (MCP / HTTP / CLI)

**Think about:** agents and saved prompts calling tools by name and argument shape.

- Inputs accept recipes at **any** supported `schemaVersion` (migrate at the boundary). Outputs always use the current version and include `schemaVersion` / `engineVersion` so callers can tell.
- Additive optional params are free.
- Breaking a shape: change it, update **every caller in the repo** (skills, scripts, fixtures, UI) in the same PR, and record it in the decision log. There are no external consumers, so no long deprecation.
- The tool description is part of the contract. Update it with the shape.
- MCP recipe inputs advertise the current schema's JSON Schema but pass the raw JSON to `parseRecipe` (see `generationRecipeInput` in `packages/triangle-mcp/src/server-helpers.ts`: `z.unknown().meta({…z.toJSONSchema(recipeV1)})`). When a new `schemaVersion` lands, advertise the new schema; older recipes still parse because migration happens in `parseRecipe`.
- **On every `schemaVersion` or engine bump that changes recipe shape or field docs:** check that the advertised JSON Schema stays in sync with what `parseRecipe` accepts. Concretely: (1) `z.toJSONSchema(recipeV1)` (or the new frozen schema) still feeds `generationRecipeInput`'s `.meta(...)`; (2) `tools/list` for `roll` / `sequence` / `save_recipe` still exposes the current fields (covered by `test:mcp` schema/advert assertions); (3) update the long `recipeDescription` string next to that advert when new bases or fields need model-facing prose. Do not validate the advert by tightening runtime Zod on the MCP boundary — `parseRecipe` remains the only recipe validator.
- The **MCP protocol revision** (currently `2026-07-28`, via `@modelcontextprotocol/server` v2) is not our tool contract. Upgrade the SDK in its own commit; `test:mcp` pins the revision and also checks legacy-handshake clients.

## Renderer goldens

Committed SVGs for fixture scenes. If a renderer change alters goldens while scenes are unchanged, that's a renderer change only. Regenerate intentionally, and look at a PNG before and after.

## Legacy app (`sketches/*.json`)

The current editor's `SketchDocument` has no version field and is out of scope for this scheme. Its golden is `sketches/examples/default-new-sketch.json` (see the `canvas-sketch-vibe` skill). Bring old sketches forward with a one-way importer to a recipe, not by versioning `SketchDocument`.

## Where things live (`packages/triangle-core/`)

| Concern | Path |
| ------- | ---- |
| Version constants | `src/version.ts` |
| Frozen schemas | `src/recipe/schema-v{n}.ts` (public barrel) + live `schema-*.ts` subschemas under `recipe/` |
| Migration chain (boundary) | `migrations` map in `src/recipe/parse-recipe.ts` |
| Fixtures, every version | `fixtures/recipes/v{n}/*.json` |
| DB tables / migrations | recipe/roll: `src/store/schema.ts`; hosted app: `server/persistence/schema.ts`; SQL: `migrations/` |
| Tool contracts | CLI: `src/cli.ts` entry + `src/cli/` command modules; MCP: `packages/triangle-mcp/src/tools/{recipe,roll,sequence,palette}.ts` (names, schemas, descriptions; assembled by `create-server.ts`); callers: `make-art` skill, `docs/recipes.md`, tests |
| Golden SVGs (seed `golden`) | `test/__goldens__/v{n}/*.svg`; regenerate with `npx vitest run -u` only for a deliberate bump |
| Released engines | `src/engines/v{x}-{y}-{z}.ts`; dispatcher `src/engines.ts` + `generate.ts` |
| Historical engine goldens | `fixtures/engine-compat/<semver>/` and `fixtures/engines/<semver>/historical-matrix.json` |

## Before declaring done

- [ ] Routing table checked; every applicable version bumped, or a written reason why not
- [ ] Old fixtures untouched and passing; new fixtures added
- [ ] New goldens added for new behavior; existing golden and fixture files not edited (`pr-guard`)
- [ ] Advertised MCP recipe JSON Schema (`generationRecipeInput` / `z.unknown().meta(...)`) still matches `parseRecipe` after a schema or engine bump (see Tool contracts above)
- [ ] `npm run verify` passes (see the `verify` skill)
- [ ] Decision log updated if a schema, engine-major, scene, or contract change happened
