# MCP server

The **triangle** MCP server lets an agent work with the same engine and library
as the app. It can list presets, validate a recipe, roll and save art, star
rolls, and return images back into the chat.

There are two ways to connect:

- **Cursor, local (stdio)** — the repository's `.cursor/mcp.json` starts the
  server on your machine and uses your local `data/art.sqlite`.
- **Hosted (HTTP)** — `POST /mcp` on the deployed app. It shares the hosted
  library, so rolls saved through it appear on [Rolls](/rolls).

Both speak the same tools and share the same engine pins. The private
`@traingles` shadcn component registry (`GET /r/*.json`) is a different
Bearer-auth surface; see the repo operator note [`docs/registry.md`](../registry.md).

## In Cursor (stdio)

The repository ships `.cursor/mcp.json`, so the **triangle** server appears under
**Customize → MCP**. Enable it, then ask in chat. For example:

- "Show me the triangle presets, then roll green-field 4 times." Those rolls are
  stored. Pass `save: false` on the `roll` tool for a throwaway preview.
- "Make it pink on navy with fewer, bigger triangles. Roll 4."
- "Save that recipe as `navy-pink` and save 6 rolls." Then "Star the second and
  fifth."
- "Show my starred rolls."
- "Give me roll `<id>` at 3000px."

The checked-in config looks like this:

```json
{
  "mcpServers": {
    "triangle": {
      "type": "stdio",
      "command": "${workspaceFolder}/node_modules/.bin/tsx",
      "args": ["${workspaceFolder}/packages/triangle-mcp/src/server.ts"],
      "env": {
        "ART_DB_PATH": "${workspaceFolder}/data/art.sqlite"
      }
    }
  }
}
```

Other MCP clients can run `npm run mcp` for the same stdio server. It speaks MCP
protocol `2026-07-28` and still serves clients on the older `initialize`
handshake. Set `ART_DB_PATH` to choose another database file.

## Hosted (POST /mcp)

### Connect an OAuth app

Point your client at the hosted `/mcp` URL. Sign in as the owner, check the callback host and approve only the permissions you need. Read is required. Under [MCP access](/settings/mcp), **Connected apps** shows permissions and last use. **Disconnect** immediately ends all sessions for that app.

Clients can identify themselves with an HTTPS metadata document (CIMD) or register at `POST /oauth/register` with `token_endpoint_auth_method` set to `none`. Redirects must match exactly and use HTTPS or HTTP loopback. Use S256 PKCE and the full MCP URL as the resource. Access lasts up to an hour. Save each new refresh token before using it again. Replaying an old one revokes the grant. Refresh within 30 days and reconnect after 90 days. To end a grant, send the client ID and token as form fields `client_id` and `token` to `POST /oauth/revoke`.

### Personal tokens

Open [MCP access](/settings/mcp) as the signed-in owner. Name each client, choose an expiry (90 days by default, up to one year), and copy the generated secret once into the client's bearer field. Never paste it in chat. Revoke individual tokens here. To rotate, create the replacement, update the client and revoke the old token. Up to 50 active tokens are supported per owner and environment.

Read access includes artwork, recipes, batches, palettes, resources and validation. Generate permits AI drafts, tweaks, sequences and rolls including saves. Batch can run and store variations. Edit permits recipe and palette updates, upgrades and stars. Delete removes palettes and live links. For overnight variations choose Read, Generate and Batch.

Tokens survive restarts on persistent storage. Only digests and grant metadata are stored in a separate SQLite file beside the art database (art.sqlite.mcp.sqlite). Keep this file private and separate per environment. Losing it invalidates personal tokens. Restoring an old copy may restore revoked credentials. The optional operator bearer retains unrestricted access.

The deployed app exposes the same server over Streamable HTTP at:

```text
https://traingles.com/mcp
```

Staging uses `https://staging.traingles.com/mcp`. The endpoint is POST-only and
stateless, and it shares `/data/art.sqlite` with the hosted app.

The browser GitHub session does not apply here. Send a **Bearer token** instead:

```json
{
  "mcpServers": {
    "triangle-hosted": {
      "url": "https://traingles.com/mcp",
      "headers": {
        "Authorization": "Bearer ${env:MCP_TOKEN}"
      }
    }
  }
}
```

The example uses an environment variable on the client. You can also use the client’s secure token field. No shared server token is needed for personal access.

If neither owner authentication nor an operator secret is configured, `/mcp` answers `503` with
`WWW-Authenticate: Bearer` while the rest of the app keeps running. A missing or
wrong token is `401` with the same challenge. Browser requests from an origin
other than the app's own, or one not explicitly allowed, get `403`. Clients that
send no `Origin` header, such as Cursor and curl, are allowed.

## Tools

| Tool | What it does |
| ---- | ------------ |
| `list_presets` | The same starting recipes as [Presets](/docs/presets). |
| `validate_recipe` | Returns `{ ok, schemaVersion, name, warnings }`. Warnings flag footguns the schema allows, such as a `contain` image that letterboxes under `placement`. |
| `roll` | Rolls a recipe. It saves the revision and the rolls unless `save` is false. Accepts an inline recipe, a stored name, or `recipe.base: { rollId, lock, ids? }` to start from a saved roll's scene. Pass `responseFormat: "url"` to get only a roll ID and PNG URL for each saved roll. |
| `sequence` | Rotoscopes frames through one layer at one seed and an exact `engineVersion`. Frames are ephemeral and are not saved as rolls. |
| `retile_gif` | Decodes a GIF (`url` or `uploadId` from `POST /api/mcp/uploads`), renders each frame through one recipe + seed, and returns private-by-default GIF/PNG URLs only (never base64). Same `generate` scope as `roll` / `sequence`. Optional `layers` injects the frame into several stacked layers. Optional `animate` steps recipe paths across frames. Optional `removeBackground` cuts the subject out of each frame with on-server U²-NetP before tiling. |
| `save_recipe` | Saves or updates a recipe by name. Identical JSON adds no revision. |
| `list_recipes` | Lists stored recipes, newest first. |
| `get_recipe` | Returns a stored recipe and its pin. |
| `list_rolls` | Lists rolls. |
| `star_roll` | Adds or removes a roll from Starred. |
| `get_roll_image` | Returns a roll's PNG plus `resource_link` blocks for its HTTPS PNG and SVG. Omit `width` to get the stored image; a width re-renders with the roll's pinned engine. Pass `size` (Printful / paper preset such as `18x24`, `24x36`, `mug-11oz`, `iphone-case`, `sticker-5x5`, or custom `WxH`, plus optional `units`, `orientation`, `dpi`, `bleed`, `cropMarks`) for an export-only physical print. |
| `upgrade_recipe` | Copies a revision onto a newer pin. The original stays. |
| `upgrade_roll` | Copies a roll onto a newer pin, keeps the source seed, and sets `parentRollId` to the source. |
| `list_palettes` | Lists saved named palettes (`kind: "palette"`). |
| `get_palette` | Returns one named palette by name or id. |
| `save_palette` | Creates or overwrites a named palette. Overwrite propagates live-linked layers as new revisions. |
| `rename_palette` | Renames a named palette. Links stay by id. |
| `delete_palette` | Deletes a named palette and its live links. Recipe hex snapshots stay. |
| `apply_palette` | Copies a palette into a stored recipe layer. `mode: "copy"` (default) is unlinked; `mode: "link"` keeps a live reference outside the recipe schema. |
| `run_batch` | Stores variations and returns a text summary and review URL. |
| `list_batches` | Lists recent batches and review counts (limit 1–20). |

### Tool errors

Tool failures come back as a normal tool result with `isError: true` and actionable
text (not a JSON-RPC protocol error). Caller-facing failures — validation,
not-found (`StoreError`), upstream fetch non-2xx/timeout/size caps
(`SafeFetchError`), GIF decode mistakes, and a thrown `RecipeError` (remapped to
`invalid recipe:…`) — use `McpCallerError` (or a recognized sibling) so Sentry
does not treat them as unhandled exceptions; they still set `isError: true` on
both stdio and hosted `POST /mcp` (`createMcpHandler`). Real server faults still
report. This table mirrors the matrix tests in
`packages/triangle-mcp/test/tool-error-matrix.test.ts` and
`server/mcp-route.test.ts`.

| Tool | Success sample | `isError` sample |
| ---- | -------------- | ---------------- |
| `list_presets` | Empty args → preset list | — (no application failure path) |
| `validate_recipe` | Valid recipe → `{ ok: true, … }` | Invalid recipe JSON (`RecipeError`) |
| `roll` | Tiny recipe, `save: true` | Invalid recipe JSON (`RecipeError`) |
| `sequence` | One frame + exact `engineVersion` | Invalid recipe JSON (`RecipeError`) |
| `retile_gif` | Upload or https GIF + exact `engineVersion` | Missing `url`/`uploadId`, invalid recipe, over-limit GIF |
| `save_recipe` | Valid named recipe | Invalid recipe JSON (`RecipeError`) |
| `list_recipes` | First page | Tampered / invalid `cursor` |
| `get_recipe` | Stored name | Unknown name |
| `list_rolls` | First page | Tampered / invalid `cursor` |
| `star_roll` | Existing `rollId` | Unknown `rollId` |
| `get_roll_image` | Existing `rollId` | Unknown `rollId` |
| `upgrade_recipe` | Stored name + retained pin | Unknown name |
| `upgrade_roll` | Existing `rollId` + retained pin | Unknown `rollId` |
| `list_palettes` | Empty args → palette list | — (empty library is success) |
| `get_palette` | Saved name | Unknown name |
| `save_palette` | Name + `#rrggbb` list | Empty / invalid colors |
| `rename_palette` | Existing name → new name | Unknown name |
| `delete_palette` | Existing name | Unknown name |
| `apply_palette` | Palette + stored recipe | Unknown palette or recipe |
| `run_batch` | Grid within cap | Invalid spec or over-cap grid |
| `list_batches` | Recent summaries | Limit outside 1–20 |

External calls set `openWorldHint` to true for `sequence`, `retile_gif`, `draft_recipe`, `tweak_recipe` and `submit_feedback`.

### Feedback (disabled)

`submit_feedback` requires `summary`, `goal`, `tool` and `problem`. Optional fields are
`rollId`, `recipeId`, `suggestedFix` and `severity`. Omit credentials. Both transports
return an error without filing or queuing reports. A shared bearer cannot identify Pat.

Pending review, the mock path allows three attempts per session per minute and appends
matching tool and problem reports to an open Linear issue. Reports are untrusted text
for human triage only. They cannot authorize builds or deployments.

New work in the app starts at **1080×1920 (9:16 iPhone portrait)**. MCP does not
invent a canvas: `recipe.canvas.width` and `height` are required, so pass them in
an inline recipe or copy the `iphone-portrait` preset returned by
`list_presets`. The `width` argument on `roll`, `sequence`, and
`get_roll_image` is a preview/export width, not a canvas default.

A few behaviours worth knowing:

- An inline recipe with no `name` is stored as `untitled-` plus a short hash of
  the parsed recipe, so the roll still shows up in the feed.
- `parentRollId` on `roll` stores the result as a child of that roll when saving
  stays on.
- `roll` and `sequence` accept `recipe.base: { rollId, lock, ids? }` instead of
  an inline `scene`. The hosted boundary loads that stored roll's saved scene
  before generate. Rolls saved before engine 2.2.0 have no stored scene, and
  older pins reject `base`.
- `list_recipes` and `list_rolls` are paged: pass `limit` (default 20, max 200)
  and the previous response's opaque `nextCursor` as `cursor`. An invalid or
  tampered cursor returns a tool error.
- `roll` has an image response budget of `count × width` ≤ 8192 preview pixels, such as
  8×512 or 4×1024. Larger requests fail with `isError`; save the rolls and use
  `get_roll_image` instead. Local previews default to 512 px wide and hosted
  previews to 384 px. Saved rolls are still stored at full canvas size.
- With `responseFormat: "url"`, `roll` returns `{ rolls: [{ rollId, url }] }`
  in the structured result and its text copy. Each URL points to the full-size
  stored PNG. Leave `save` on. URL responses skip preview rendering, so the
  preview width and image response budget do not apply.

## Prompts

The server advertises one prompt, **`make-art`**. Its arguments are `idea` (what
the piece should look like) and `preset` (where to start; default `green-field`).
It returns the same loop as the [`make-art` skill](../../.cursor/skills/make-art/SKILL.md)
and the [first-image guide](../guides/first-image/README.md): start from a
preset, edit the fewest fields, roll 3–4 previews and look at them, keep and star
a keeper, then export. Its text is plain guidance; it does not call tools for
you.

## Resources

Read `triangle://capabilities` for a compact JSON summary of the latest engine version, canvas and item limits, embedded PNG bounds, layout styles, design types, and five recent release titles.

Read `triangle://engines` for the JSON engine catalog with version pins, titles,
UTC dates, and feature gates. It matches `npm run triangle -- engines --json`.

Roll images are MCP resources at the **same HTTPS paths the app already serves**:

```text
https://traingles.com/api/rolls/<rollId>.png
https://traingles.com/api/rolls/<rollId>.svg
```

These are the URLs behind [`/lab`](/lab), the roll detail page, and the roll
tile menu. `resources/list` returns the newest 50 rolls (PNG and SVG each) plus
stored recipes; `resources/read` accepts any stored roll id, not only the listed
page. Recipe resources use `triangle://recipes/<recipeId>` and return the saved
recipe JSON.

The allowlisted how-it-works Markdown from [`/docs`](/docs) and
[`/guides`](/guides) is also a resource set, listed **ahead of** the rolls:

```text
triangle://docs/<slug>      # e.g. triangle://docs/recipes
```

Read `triangle://docs/index` for the docs home, `triangle://docs/recipes` for
the full field reference, and `triangle://docs/first-image` for the worked
make-art example. Each resource returns `text/markdown` with the exact bytes the
app renders; operator docs and skills are never exposed. `resources/list` lists
the whole small set, so an agent can discover it without a `get_guide` tool.

Saved `roll` results in the default image format and all `get_roll_image` results include
[`resource_link`](https://modelcontextprotocol.io/specification/2026-07-28/server/resources)
content blocks pointing at the HTTPS PNG and SVG. A client can pass either URI,
or the PNG URL from a URL-format response, to `resources/read` over MCP. The direct URL is behind
the app's GitHub session, so opening it in a browser still needs the owner's
login. A `save: false` preview has no stored roll, so it has no link. Links use
`APP_ORIGIN` when it is set (the deploy's canonical public origin); otherwise
hosted `/mcp` uses the request origin, and stdio falls back to
`http://localhost:5173`.

## Sequences over MCP

`sequence` draws one frame after another through a single layer at one seed and
an exact engine pin. Positions stay put; only the sampled image changes.

- Pass `frames` as base64 PNG/JPEG, data URIs, or HTTPS URLs. Hosted decoded
  caps are 48 frames, 2 MB per frame, and 32 MB total (https-fetched frames).
- The hosted request body is capped at 4 MiB (`maxRequestBodySize`, set
  explicitly). A declared `Content-Length` over that is 413 before the body
  is read, and `Expect: 100-continue` is not continued, so the cap does not
  depend on socket buffer size. Inline base64 shares that budget with the
  JSON around it (~3 MiB decoded in practice), so prefer HTTPS URLs for
  larger sets; the server fetches them and the decoded caps still apply.
- At most 8 MiB of rendered output comes back per call. Over that, use fewer
  frames, a smaller canvas, or `encode: "gif"`.
- `encode: "gif"` returns one GIF. There is no hosted MP4.
- Recipes with `placement.action: "retry"` are refused, because retrying would
  make frames flicker.

## Retile a GIF

`retile_gif` turns an animated GIF into a tessellated triangle-art GIF on the
server so image bytes never enter the agent context.

- Pass exactly one of `url` (https, SSRF-safe) or `uploadId` from
  `POST /api/mcp/uploads` with the same Bearer token and `generate` scope.
  Upload `Content-Type` must be `image/gif`; the body is raw GIF bytes (not
  multipart, not base64 JSON). https fetches send
  `User-Agent: traingles-retile/1.0 (+https://traingles.com)` so CDNs that
  reject empty agents still serve the GIF.
- Unknown top-level arguments return a caller error naming the fields before
  the tool reads an upload or fetches a URL.
- On engine 2.16.0 and later, two visible `fills` entries in order, `pixel` then
  `none`, default to a 50% cell skip on grid, tessellate and sierpinski layouts.
  Each layer uses the same mask across frames. Changing `seed` changes the mask
  unless the layout supplies its own `skipSeed`. An explicit `skipRatio` wins.
- Requires `seed`, an exact `engineVersion`, and either an inline `recipe` or a
  stored `name`. Optional `fps` (1–50), `maxFrames`, `width`, `loop`, `layer`
  (default 0), and `layers` (for example `[0,1,2]`). Pass `layer` or `layers`,
  not both. Each listed layer receives the current frame and keeps its own
  layout, frame, fill, stroke, rotation, opacity, and blend. Unlisted layers remain in place.
  Inline recipes may omit `designs.image` on injected layers; the tool fills a
  placeholder before validation, then injects each GIF frame.
- Optional `animate` steps recipe values across frames. Each entry is either
  `{ path, values, mode: "loop"|"pingpong"|"random", every }` (`every` is frames
  per step, default 1) or `{ path, from, to, easing }` (`linear`, `ease-in`,
  `ease-out`, `ease-in-out`, or `smootherstep`). Paths are dot-separated recipe
  fields in the original recipe, for example `layers.0.transform.rotate`,
  `layers.0.designs.fill`, `layers.0.designs.palette`, or `layers.0.opacity`.
  Unknown paths fail with the path in the error. `random` is seeded from the
  tool `seed`, so the same seed repeats. Switching fill basis should set the
  whole `fill` object.
- Source frame delays are preserved by default and clamped to at least 2
  centiseconds. Pass `fps` to resample uniformly.
- Optional `removeBackground: true` runs free on-server U²-NetP (Apache-2.0,
  ~4.6 MiB weights) on each decoded frame before tiling. The alpha mask drops
  background tiles to transparent (or the canvas background) under the usual
  pixel/placement alpha rules. Expect roughly +1–2 seconds per frame on the
  shared CPU VM after the model is loaded; a 33-frame retile that already takes
  ~20s will grow accordingly. No paid API and no new secrets.
- `visibility` defaults to `private`. Private `gifUrl` is a short-lived signed
  link (HMAC, 24h) that MCP clients can fetch without a browser session; the
  signed-in owner can also open the unsigned artifact path. Set
  `visibility: "public"` to publish an image-only share and receive `shareUrls`.
  Revoking the share also removes public GIF access. Estimated work is capped
  (~1M triangle-frames; triangles × frames, ×2 with `removeBackground`) so heavy
  calls fail with guidance instead of hanging until an MCP timeout. Per-frame
  progress notifications are sent when the client provides a `progressToken`.
  The same 8 MiB rendered-output budget, 48-frame cap, and 1024px source-image
  limit as `sequence` apply. Nested `animate` paths such as
  `layers.N.designs.layout.columns` merge into the existing layout object.

## Related

- [Recipes](/docs/recipes) — the JSON these tools read and write.
- [Presets](/docs/presets) — what `list_presets` returns.
- [Engine pins](/docs/lab/engines) — why a roll keeps its engine version.
- [Glossary](/docs/glossary) — recipe, roll, revision, pin, and base.

## Batch exploration

Call `run_batch` once for a sweep. Never loop `roll`. With a stored recipe named
`green-field`, this grid renders nine variations with the same seed.

```json
{
  "name": "Canvas sizes",
  "base": "green-field",
  "mode": "grid",
  "axes": [
    { "path": "canvas.width", "values": [256, 384, 512] },
    { "path": "canvas.height", "values": [256, 384, 512] }
  ],
  "seeds": { "mode": "fixed", "seed": "spring" }
}
```

Replace `base` with your stored name, revision (`name@2`), or inline recipe.
Use dot paths for other fields. The default cap is 200. Set `max` up to 1000 for
larger runs. The call waits for completion and returns one JSON text block
with counts, sample skip reasons and a `reviewUrl`. Review there or use
`list_batches` with `{"limit":5}` to find recent batches and review counts.
For ids and diffs only, call `list_rolls` with `{"batchId":"...","limit":50}`
and pass `nextCursor` as `cursor` for subsequent pages. This includes all
review states. Ordinary roll lists hide unreviewed and rejected rolls.

### Reviewing a batch

Submit one spec with `npm run --silent triangle -- batch spec.json` or MCP `run_batch`. Give the owner the returned review URL. Open /batches to resume review, keep with K, reject with X and undo with U. Kept rolls appear in Rolls and Artworks. Use the tile preview to re-roll in Lab.

## Draft and tweak from the CLI

Set `CSV_SERVER_URL` to the hosted origin, such as `https://staging.traingles.com`.
Set `CSV_MCP_TOKEN` to a personal grant with the `generate` scope or the operator
bearer token. The server handles provider credentials, routing and limits.

```bash
npm run --silent triangle -- draft --prompt "Mist over hills" --width 800 --height 600 --palette '#233344' '#ddeeff' > hills.json
npm run --silent triangle -- tweak --instruction "Add more contrast" --recipe hills.json > contrast.json
npm run --silent triangle -- tweak --instruction "Use warmer colors" --roll "$ROLL_ID"
```

Draft accepts an optional `--reference-roll <hosted-roll-id>`. Tweak requires
exactly one of `--roll` or `--recipe`. The commands send inputs, including any
local recipe, to hosted MCP for inference. They write validated recipe JSON to
stdout and warnings, edit summaries or errors to stderr. Errors exit nonzero.
Neither command saves to the library. Use `save` explicitly to store a recipe.

### Private styles

With read access, use `list_styles` or `get_style` (name or id). With edit access,
`save_style` takes a name, one to eight ordered `surface` passes and an optional
`palette` name or id. The store saves the palette id. Set `overwrite: true` to
replace an existing name. Use `apply_style` with `name` and a stored `recipe`
on engine 2.22.0 or later. It copies the passes, any palette colors into layer
zero (replacing its palette link), and `style` metadata (id, name, updatedAt).
Use `mode: "link"` to receive revisions on style edits. Deletion leaves snapshots
intact. Public shares omit style metadata and styled surface passes.

The authenticated HTTP API lists styles at `GET /api/saved-designs?kind=style`.
POST the save fields with `kind: "style"` to `/api/saved-designs`. GET, PATCH or
DELETE by id. PATCH accepts partial fields and `palette: null` removes the
reference. POST `recipe` and optional `mode` to `/api/saved-designs/:id/apply`.
