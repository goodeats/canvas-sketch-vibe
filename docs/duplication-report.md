# Duplication report: maintained TypeScript and TSX (PAT-349)

Snapshot on 2026-12-21 from `dev` at `1c18ab9`, using `jscpd` 4.0.5 on the
checked-in tree. This is an evaluation, not a CI gate: no package dependency,
no required check, and no production rewrite.

## Reproduce

```bash
npx tsx scripts/duplication-report.ts
```

The script pins `jscpd@4.0.5` through `npx --yes` (nothing added to
`package.json`), runs the maintained-source and test scopes separately, and
prints the totals plus the 15 largest clones. Matching uses the jscpd defaults
of 5 lines / 50 tokens in mild mode, with `maxLines` and `maxSize` raised so
large files are not skipped (the defaults omit files over 1,000 lines, including
`scripts/agent-loop.ts`, `server/persistence/artwork-store.ts`, and four large
test files).

Scope and exclusions are encoded in `scripts/duplication-report.ts`:

- **Maintained source:** `.ts` and `.tsx` under `src/`, `shared/`, `server/`,
  `packages/`, `app/`, and `scripts/`.
- **Tests (reported separately):** `*.test.ts(x)`, `*.spec.ts(x)`, everything
  under `e2e/`, and test helpers under any `test/` directory (including
  `server/test/` and `packages/*/test/`).
- **Excluded from both:** generated/build dirs (`node_modules`, `dist`,
  `build`, `coverage`, `storybook-static`, `.react-router`, `playwright-report`,
  `test-results`), frozen engine snapshots
  (`packages/triangle-core/src/engines/**`), fixtures/goldens/snapshots
  (`fixtures/`, `fixtures.ts`, `__goldens__/`, `__snapshots__/`), and ambient
  `.d.ts` files. `src/components/ui` and `src/registry` are included as
  checked-in source; `registry/r` is not under the walked source roots.

## Results

| Scope | Files | Lines | Clones | Duplicated lines | Duplicated tokens |
| ----- | ----- | ----- | ------ | ---------------- | ----------------- |
| Maintained source | 686 | 80,460 | 216 | 2,450 (3.04%) | 24,523 (3.29%) |
| Tests | 235 | 38,715 | 280 | 3,088 (7.98%) | 37,648 (7.97%) |

## Main findings

Duplication in maintained source is low (about 3%) and no clone is a whole
copy-pasted module. The largest matches are 28 lines. The main clusters are:

- **Docs and guides route modules — boilerplate, ~19 near-identical routes.**
  `src/routes/docs*.tsx` and `src/routes/guides*.tsx` share an 11-line
  loader/route wrapper (209 duplicated lines in total), differing only in the
  page title and `DocsView` `doc` id. Example: `src/routes/guides.tsx` vs
  `src/routes/docs.tsx`. Repeated by framework design today; a generator or
  shared factory could remove it later, but it is not a copy-paste defect.
- **Studio CRUD screens — real duplication.** Collections, campaigns, offers,
  publications, and saved-designs repeat the same result alert, form shell,
  and card markup, and detail pages repeat the assigned-artwork item markup
  (18–24-line matches across `src/features/studio/components/*` and
  `src/features/saved-designs/components/*`). This is the clearest future
  extraction candidate (`ChipList`, result message, card/list shell), not a
  rewrite for this ticket.
- **Sidebar select rendering — real duplication.** `design-row-fields.tsx`
  and `sidebar-select-field.tsx` duplicate the grouped/ungrouped
  `SelectGroup`/`SelectItem` mapping (24 lines).
- **HTTP response helpers — real duplication.**
  `src/routes/generation-http.server.ts` and
  `src/routes/sketch-http.server.ts` repeat the JSON, empty, and binary
  response/error helpers (three matches, 56 lines). A shared route-response
  helper would be a small, contained cleanup.
- **Filename dedupe helper — real duplication.**
  `shared/generation/prompt-library.ts` and
  `shared/sketch/sketch-asset-filename.ts` share the same 20-line
  `dedupe…Filename` loop. Could become one utility.
- **Stories and local self-clones — real but low value.**
  `design-types.stories.tsx` repeats panel demo wrappers (28, 22, and 17
  lines), `design-variant-row.stories.tsx` repeats a story wrapper (19),
  `print-export-presets.tsx` repeats two preset groups (16), and
  `execute-template-draw.ts` repeats the highlight-stroke block (19).
  Story/demo repetition is not worth a gate; the preset and template blocks
  are small optional cleanups.
- **Registry explorations/dialogs.** `src/registry/radix-nova/...` repeats
  preview tabs, details menus, and rename/duplicate dialog markup
  (`sketch-preview-mode-tabs.tsx` vs
  `sketch-workspace-toolbar-explorations.tsx`, 28 lines; dialog fields 17
  lines). Some of this lives in exploration/demo components and can be trimmed
  when that surface is revisited.

## Top matches reviewed for false positives

| Match | Verdict | Why |
| ----- | ------- | --- |
| `shared/studio/publications.ts` self (21 lines) | False positive for action | `PublicationSummary` and `PublicationInput` repeat field declarations; type shapes, not executable logic. Deriving one from the other would couple form input to display/DTO concerns for little gain. |
| `shared/studio/campaigns.ts` ↔ `server/persistence/artwork-store.ts`, `shared/studio/publications.ts` ↔ `artwork-store.ts` (20–21 lines each, ~75 lines) | False positive for action | Persistence row types intentionally mirror shared DTO interfaces. Type-only rows and `toSummary` mappers are explicit boundary code; merging would create cross-layer coupling. |
| `scripts/required-checks.ts` ↔ `scripts/review-dependabot-bump.ts` (7 lines) | False positive | Standard `import.meta.url` CLI entrypoint guard. Error handling after it differs. |
| `src/routes/api.rolls.$rollId.reroll.ts` ↔ `…star.ts` (14–15 lines), `api.rolls.$rollId.{json,jpg,svg,webp}.ts` (6 lines), `api.sketches.$id.*` (10–12 lines) | Low-value boilerplate | Thin React Router resource-route wrappers/parsers; extracting hides the route contract and saves little. |
| `src/lib/browser-png-data-uri.ts` ↔ `packages/triangle-core/src/image/png-data-uri.ts` (8 lines) | Intentional parity | Browser stand-in deliberately mirrors the server cap/byte-length helper without importing `node:zlib`/`pngjs`; the comment at the top of the browser file says so. |
| `shared/photo/limits.ts` ↔ `packages/triangle-core/src/sequence/fit-png.ts` (15 lines) | Intentional separation | Same 8-line `dimensionsForMaxEdge` math in client/photo and package/sequence layers; sharing would couple the package to app-side photo code. |
| `server/persistence/artwork-store.ts` ↔ `server/services/publication-service.ts` (22 lines) | Real but mechanical | Both map a publication row to a summary DTO field by field. Common shape is intentional at the persistence/service boundary; worth revisiting only with a broader DTO cleanup. |
| `server/mcp-route.ts` ↔ `server/registry-route.ts` (14 lines) | Real helper duplicate, security-sensitive | Bearer parsing/SHA-256 timing-safe comparison is copied. Keep in mind if auth code changes, but not a reason to add duplication automation. |
| `src/routes/generation-http.server.ts` ↔ `sketch-http.server.ts` (56 lines across 3 clones) | Real duplication | Strongest small refactor candidate, but contained and not urgent. |
| Studio list/detail, sidebar select, filename dedupe matches | Real duplication | Repeated UI shells and small helpers; candidate cleanup, no behavioral bug and no need for a global gate. |

Test matches were reviewed separately. The largest are copied test fixtures and
per-version engine test helpers, not production code:

| Test match | Verdict | Why |
| ---------- | ------- | --- |
| `engine-2-10-0.test.ts` ↔ `engine-2-9-0.test.ts` (71 lines; smaller 20–29-line matches across engine 2.5–2.10 tests) | Real but intentional isolation | Historical engine suites keep self-contained fixture builders (`structuredRecipe`, `sharedVertexCount`, `scanFrameCoverage`). Extracting them couples independent frozen-engine proofs. |
| `shared/sketch/fill-color.test.ts` ↔ `line.test.ts` (48 lines), `rotate.test.ts` ↔ `size.test.ts` (39), `layout.test.ts` ↔ `size.test.ts` (38), `line.test.ts` ↔ `stroke-color.test.ts` (31) | Real fixture duplication | The same `baseParams` test fixture is copied per file. A shared test fixture helper could shrink it, but local fixtures keep each test readable and independent. |
| `server/persistence/collection-store.test.ts` ↔ `publication-store.test.ts` (34 lines), `artwork-store.test.ts` ↔ `share-store.test.ts` (25), campaign/publication/offer/dashboard store imports (19–22 lines) | Real fixture/setup duplication | Same in-memory store seeding and fixture path boilerplate. Candidate for a persistence test helper if tests are refactored. |
| MCP/HTTP test setup matches (`server/*.test.ts`, `packages/triangle-mcp/test/*`, `e2e/*.spec.ts`, 13–31 lines) | Real test setup duplication | Ops helpers (`newestRoll`, env save/restore, app setup) are repeated. Test-only; no production risk and no need for a gate. |

## Recommendation

**Do not add automated duplication checking as a required check or dependency
now.** The maintained-source rate is only 3.04%, the largest clone is 28 lines,
and the top volume is framework/fixture/type-shape repetition that a threshold
gate would either ignore (too loose to matter) or fail on intentionally
(forcing churn and false positives). Tests are higher at 7.98%, but the
repeated blocks are mostly fixture setup and per-version test helpers, where
local explicitness is valuable.

Worth keeping only the reproducible, opt-in report (`npx tsx
scripts/duplication-report.ts`) for periodic review or before a refactor. If
the maintained-source rate later rises (for example above ~5%) or a production
bug is traced to copy-paste, reconsider an advisory, non-blocking report over
a hard gate. The best small refactor candidates if code is touched anyway are
the duplicated HTTP response helpers, `dedupe…Filename`, the sidebar select
mapping, and the Studio result/card shells.
