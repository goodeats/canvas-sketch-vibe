import {
  assertReleasedEngine,
  CURRENT_SCHEMA_VERSION,
  ENGINE_VERSION,
  generate,
  generatePinned,
  MCP_RERENDER_RECOVERY_HINT,
  newSeed,
  parseRecipe,
  RecipeError,
  recipeV1,
  renderSvg,
  resolveRecipeBase,
  validateRecipe
} from '@canvas-sketch-vibe/triangle-core';
import { renderPng } from '@canvas-sketch-vibe/triangle-core/png';
import { listPresets } from '@canvas-sketch-vibe/triangle-core/presets';
import {
  assertSequenceFps,
  assertSequenceOutputBudget,
  DEFAULT_SEQUENCE_FPS,
  encodeGifBytes,
  HOSTED_SEQUENCE_FRAME_CAP,
  HOSTED_SEQUENCE_FRAME_MAX_BYTES,
  HOSTED_SEQUENCE_OUTPUT_MAX_BYTES,
  HOSTED_SEQUENCE_TOTAL_MAX_BYTES,
  runSequenceFromFrames
} from '@canvas-sketch-vibe/triangle-core/sequence';
import { openStore, type RecipeStore, StoreError } from '@canvas-sketch-vibe/triangle-core/store';
import {
  McpServer,
  type ResourceLink,
  ResourceNotFoundError,
  ResourceTemplate
} from '@modelcontextprotocol/server';
import { z } from 'zod';
import { resolveSequenceFrames, SequenceFrameError } from './resolve-sequence-frames.js';
import { untitledRecipeName } from './untitled-recipe-name.js';

export const SERVER_NAME = 'triangle';

/** Default public origin used by stdio links when `APP_ORIGIN` is unset (the local `npm run dev` host). */
export const LOCAL_PUBLIC_BASE_URL = 'http://localhost:5173';

/** Local (stdio) preview width default. */
export const ROLL_PREVIEW_DEFAULT_WIDTH = 512;
/** Remote (Streamable HTTP) preview width default; smaller PNGs keep the response light. */
export const REMOTE_ROLL_PREVIEW_DEFAULT_WIDTH = 384;
/**
 * Hosted MCP `roll` response budget: `count × width` may not exceed this many pixels.
 * Keeps a multi-PNG response from becoming a remote timeout/DoS (PAT-84).
 */
export const MCP_ROLL_PREVIEW_WIDTH_BUDGET = 8192;
/**
 * Hosted Streamable HTTP request-body ceiling, in bytes (4 MiB). Passed explicitly to
 * `createMcpHandler` as `maxRequestBodySize` (PAT-151 / GHSA-46jr-4wx8-v453); matches the SDK
 * default. A larger body gets 413 before any tool runs. Inline base64 frames plus the JSON
 * around them share this budget, so https URL frames (fetched server-side, outside the body)
 * are the way to send a larger frame set. Decoded frame limits below are separate.
 */
export const MCP_HTTP_MAX_REQUEST_BODY_BYTES = 4 * 1024 * 1024;
/**
 * Largest combined array-element + object-key count a single `tools/call` may carry
 * (`McpServer` `maxToolInputElements`, PAT-151 / GHSA-46jr-4wx8-v453). Sized above the
 * densest legitimate call that still fits the 4 MiB request body: an inline
 * `recipe.base.scene` near that byte budget is on the order of ~200k elements (a green-field
 * 2500-item scene is ~28k). `sequence`'s 48 frames are far smaller. Unset would mean no
 * structural cap; denser empty-object packing inside 4 MiB is rejected here before validation.
 */
export const MCP_MAX_TOOL_INPUT_ELEMENTS = 300_000;
/** Default and maximum page size for the `list_rolls` / `list_recipes` cursors. */
export const MCP_LIST_DEFAULT_LIMIT = 20;
export const MCP_LIST_MAX_LIMIT = 200;
/**
 * `resources/list` returns the newest rolls (PNG and SVG each) and stored recipes. It is a
 * discovery view, not a feed: `resources/read` still works for any stored roll id, so the cap
 * keeps a large library from turning `resources/list` into a multi-megabyte response.
 */
export const MCP_RESOURCE_LIST_LIMIT = 50;

type ImageBlock = { type: 'image'; data: string; mimeType: 'image/png' | 'image/gif' };
const image = (bytes: Buffer, mimeType: ImageBlock['mimeType'] = 'image/png'): ImageBlock => ({
  type: 'image',
  data: bytes.toString('base64'),
  mimeType
});

function result<T extends object>(structured: T, images: ImageBlock[] = [], links: ResourceLink[] = []) {
  return {
    content: [{ type: 'text' as const, text: JSON.stringify(structured) }, ...images, ...links],
    structuredContent: structured
  };
}

/** Canonical origin for links the API exposes over HTTPS; never includes a path or trailing slash. */
function canonicalBaseUrl(value: string | undefined): string {
  if (!value) return LOCAL_PUBLIC_BASE_URL;
  try {
    const { origin } = new URL(value);
    return origin === 'null' ? LOCAL_PUBLIC_BASE_URL : origin;
  } catch {
    return LOCAL_PUBLIC_BASE_URL;
  }
}

function withRecipeErrors<A, R>(handler: (args: A) => R): (args: A) => R {
  return (args) => {
    try {
      const out = handler(args);
      if (out instanceof Promise) {
        return out.catch((error: unknown) => {
          if (error instanceof RecipeError) throw new Error(`invalid recipe:\n${error.message}`);
          throw error;
        }) as R;
      }
      return out;
    } catch (error) {
      if (error instanceof RecipeError) throw new Error(`invalid recipe:\n${error.message}`);
      throw error;
    }
  };
}

// Advertise the full recipe JSON Schema to the model but pass the JSON through untouched: parseRecipe
// validates it (any supported schemaVersion, readable errors) and the store saves it exactly as given.
type JsonSchemaObject = Record<string, unknown>;
const { $schema: _, ...recipeJsonSchema } = z.toJSONSchema(recipeV1, { io: 'input' }) as JsonSchemaObject;
const recipeDescription = `Triangle recipe JSON (schemaVersion ${CURRENT_SCHEMA_VERSION}). Start from list_presets. Every roll re-randomizes positions, sizes, colors, rotations, and (when line.width is {min, max}) stroke widths within the ranges the recipe allows. Rotation turns the apex clockwise from up (degrees or compass N..NW). Equilateral triangles have 3-fold symmetry, so only rotation mod 120° is visible and the largest apparent tilt is 30° (NE looks like an inverted triangle tilted ~15°); prefer 15, 30, or 90 for an obvious tilt, and pair with a non-symmetric cue for a readable direction. line.width is a fixed number or {min, max} (engine 1.6.0; older pins accept only a number). Fill and stroke basis "range" (engine 1.7.0) samples each triangle on the OKLCH segment from \`from\` to \`to\` using seed:layerN:fill or seed:layerN:stroke; older pins reject it. Fill basis "match-stroke" copies that sampled stroke when the hex is in colors; a range stroke is copied for every triangle (engine 2.0.0). designs.placement (engine 2.1.0) skips or retries a triangle whose sampled points match a pixel condition on designs.image (color ΔE, a channel range, or alpha). when describes the pixels to avoid; invert: true flips it. Default sample is the centre; engine 2.4.0 adds sample centroid|vertices|all (older pins reject sample). Engine 2.4.0 treats contain letterbox samples as transparent alpha 0. skip drops a match. retry draws a new position in the layer frame from seed:layerN:placement, up to maxAttempts (default 4; prefer 8–16 for half-frame subjects). Older pins reject placement. designs.tone (engine 2.3.0) darkens or brightens fill/stroke OKLCH lightness where the same pixel condition matches (shift or proportional; no RNG). Embedded PNGs are capped at 512 KiB decoded (engine 2.3.0+; older pins keep the base64-character cap). designs.fields (engine 2.5.0) samples a noise, radial, linear, or wave field at each triangle centre; target "size" sets the side in designs.size units (clamped to min/max, then format/basis), target "rotation" sets the angle in degrees clockwise from up (absolute, replacing the rotate draw), target "colour" shifts fill OKLCH lightness by the sampled value through tone's shift mapping, and target "density" is a keep probability clamped to 0..1 that culls triangles after placement using one draw per slot from seed:layerN:field. Older pins reject fields. Layout (engine 2.6.0): "grid" rows × columns and "tessellate" mesh give triangle N a stable cell index across frames and, at jitter 0, across seeds; the optional layout "jitter" (0..1, omitted = 0) blends the cell centre toward a seeded random point inside the layer frame and is drawn from seed:layerN:position only when greater than 0. Colours, size, rotation, and fields stay seeded. Old pins reject jitter. Presets: placement-skip-quadrant, placement-retry-subject, placement-sample-vertices, tone-darken-quadrant, grid-jitter, tessellate-jitter.`;

/**
 * Generating tools also accept `base.rollId` (PAT-139): the store/API boundary loads that
 * roll's saved scene and hands generate the canonical inline `base.scene`.
 */
function withBaseRollId(schema: JsonSchemaObject): JsonSchemaObject {
  const properties = schema.properties as JsonSchemaObject;
  const base = properties.base as JsonSchemaObject;
  const baseProperties = base.properties as JsonSchemaObject;
  return {
    ...schema,
    properties: {
      ...properties,
      base: {
        ...base,
        properties: {
          ...baseProperties,
          rollId: {
            type: 'string',
            minLength: 1,
            description:
              'Stored roll id (see list_rolls) whose saved scene becomes base.scene. The hosted boundary resolves it before generate. Exactly one of scene or rollId.'
          }
        },
        required: (base.required as string[] | undefined)?.filter((key) => key !== 'scene') ?? ['lock'],
        oneOf: [{ required: ['scene'] }, { required: ['rollId'] }],
        description:
          `${String(base.description ?? '')} Alternative: pass rollId and the hosted boundary loads that roll's saved scene (rolls saved before engine 2.2.0 have none). Exactly one of scene or rollId.`.trim()
      }
    }
  };
}

const generationRecipeInput = z.unknown().meta({
  ...withBaseRollId(recipeJsonSchema),
  description: `${recipeDescription} This tool also accepts recipe.base: { rollId, lock, ids? } instead of { scene }: the boundary loads that stored roll's saved scene (engine 2.2.0+).`
});
const storedName = z.string().min(1).describe('Name (or id) of a stored recipe; see list_recipes');
const previewWidth = z
  .number()
  .int()
  .min(64)
  .max(4096)
  .describe('PNG width in pixels (height keeps the canvas aspect ratio)');
const listCursor = z
  .string()
  .min(1)
  .describe('Opaque cursor from a previous response nextCursor. Omit for the first page.');

const rollRow = z.object({
  id: z.string(),
  recipe: z.string(),
  revision: z.number(),
  seed: z.string(),
  engineVersion: z.string(),
  itemCount: z.number(),
  starred: z.boolean(),
  pngWidth: z.number(),
  createdAt: z.string(),
  parentRollId: z.string().nullable()
});

export interface CreateServerOptions {
  /** SQLite file; defaults to $ART_DB_PATH or data/art.sqlite. Opened on first use. */
  dbPath?: string;
  /**
   * Streamable HTTP / remote client. Uses a smaller `roll` preview width by default and
   * documents the response budgets the same way, but the hard limits apply everywhere.
   */
  remote?: boolean;
  /**
   * Public origin used to build `resource_link` URLs and HTTPS roll resources, for example
   * `https://traingles.com`. HTTP sets it from the request (trusted proxy aware); stdio falls
   * back to `APP_ORIGIN` or the local dev host.
   */
  publicBaseUrl?: string;
}

/** One server instance per connection; the store is opened lazily and closed with the server. */
export function createServer(options: CreateServerOptions = {}): McpServer {
  const server = new McpServer(
    { name: SERVER_NAME, version: ENGINE_VERSION },
    { maxToolInputElements: MCP_MAX_TOOL_INPUT_ELEMENTS }
  );
  const defaultPreviewWidth = options.remote ? REMOTE_ROLL_PREVIEW_DEFAULT_WIDTH : ROLL_PREVIEW_DEFAULT_WIDTH;
  const publicBaseUrl = canonicalBaseUrl(options.publicBaseUrl ?? process.env.APP_ORIGIN);

  let store: RecipeStore | undefined;
  const db = () => {
    store ??= openStore(options.dbPath);
    return store;
  };
  server.server.onclose = () => store?.close();

  const rollLink = (rollId: string, format: 'png' | 'svg'): ResourceLink => ({
    type: 'resource_link',
    uri: `${publicBaseUrl}/api/rolls/${encodeURIComponent(rollId)}.${format}`,
    name: `${rollId}.${format}`,
    description: `Stored roll ${rollId} as ${format.toUpperCase()}`,
    mimeType: format === 'png' ? 'image/png' : 'image/svg+xml'
  });

  /**
   * Hosted app routes own the bytes (`/api/rolls/:id.png` and `.svg`, same as `/lab` and the
   * roll detail page). MCP resources mirror those paths, so a `resource_link` can be read
   * through `resources/read` even when the browser session already gates the direct URL.
   */
  server.registerResource(
    'roll-assets',
    new ResourceTemplate(`${publicBaseUrl}/api/rolls/{rollId}.{format}`, {
      list: () => ({
        resources: db()
          .listRollPage({ limit: MCP_RESOURCE_LIST_LIMIT })
          .rolls.flatMap((roll) => [
            {
              uri: `${publicBaseUrl}/api/rolls/${encodeURIComponent(roll.id)}.png`,
              name: `${roll.id}.png`,
              title: `${roll.recipe} roll ${roll.id} (PNG)`,
              description: `Stored PNG for seed ${roll.seed}, engine ${roll.engineVersion}.`,
              mimeType: 'image/png'
            },
            {
              uri: `${publicBaseUrl}/api/rolls/${encodeURIComponent(roll.id)}.svg`,
              name: `${roll.id}.svg`,
              title: `${roll.recipe} roll ${roll.id} (SVG)`,
              description: `SVG re-rendered with the roll's pinned engine ${roll.engineVersion}.`,
              mimeType: 'image/svg+xml'
            }
          ])
      })
    }),
    {
      title: 'Roll images',
      description:
        'Stored roll PNG and SVG at the same HTTPS paths the app serves. Read either URI to get the bytes.'
    },
    (uri, variables) => {
      const rollId = String(variables.rollId ?? '');
      const format = String(variables.format ?? '');
      if (!rollId || (format !== 'png' && format !== 'svg')) {
        throw new ResourceNotFoundError(uri.href, `Unknown roll resource format "${format}"`);
      }
      try {
        if (format === 'png') {
          const { png } = db().getRollPng(rollId);
          return {
            contents: [{ uri: uri.href, mimeType: 'image/png' as const, blob: png.toString('base64') }]
          };
        }
        const { roll } = db().getRollPng(rollId);
        const { recipe } = db().getRevision(roll.recipe, roll.revision);
        const scene = generatePinned(recipe, roll.seed, roll.engineVersion, {
          rollId,
          width: roll.pngWidth,
          recoveryHint: MCP_RERENDER_RECOVERY_HINT
        });
        return {
          contents: [{ uri: uri.href, mimeType: 'image/svg+xml' as const, text: renderSvg(scene) }]
        };
      } catch (error) {
        if (error instanceof StoreError) throw new ResourceNotFoundError(uri.href, error.message);
        throw error;
      }
    }
  );

  server.registerResource(
    'recipes',
    new ResourceTemplate('triangle://recipes/{recipeId}', {
      list: () => ({
        resources: db()
          .listRecipes()
          .map((recipe) => ({
            uri: `triangle://recipes/${encodeURIComponent(recipe.id)}`,
            name: recipe.name,
            title: recipe.name,
            description: `Latest saved revision ${recipe.revision}.`,
            mimeType: 'application/json'
          }))
      })
    }),
    {
      title: 'Stored recipes',
      description: 'Recipe JSON by stored recipe id (the same library as list_recipes and get_recipe).'
    },
    (uri, variables) => {
      const recipeId = String(variables.recipeId ?? '');
      try {
        const stored = db().getRevision(recipeId);
        return {
          contents: [
            {
              uri: uri.href,
              mimeType: 'application/json' as const,
              text: JSON.stringify(stored.json, null, 2)
            }
          ]
        };
      } catch (error) {
        if (error instanceof StoreError) throw new ResourceNotFoundError(uri.href, error.message);
        throw error;
      }
    }
  );

  server.registerPrompt(
    'make-art',
    {
      title: 'Make triangle art',
      description:
        'The make-art loop: start from a preset, edit the fewest recipe fields, roll 3–4 previews, look at them, keep and star a keeper, then export. Mirrors docs/guides/first-mvp-image.',
      argsSchema: z.object({
        idea: z
          .string()
          .optional()
          .describe(
            'What the piece should look like in plain words, e.g. "navy with two pinks, fewer bigger triangles"'
          ),
        preset: z
          .string()
          .optional()
          .describe('Starting preset name from list_presets (default: green-field)')
      })
    },
    ({ idea, preset }) => ({
      messages: [
        {
          role: 'user' as const,
          content: {
            type: 'text' as const,
            text: [
              'Make a triangle piece with me using the triangle MCP tools.',
              `Idea: ${idea?.trim() || 'pick a look from a preset and make it ours'}.`,
              `Start from the ${preset?.trim() || 'green-field'} preset.`,
              '',
              'Loop:',
              '1. Call list_presets and copy the starting recipe. Do not invent one from nothing.',
              '2. Edit the fewest recipe fields for the idea. Prefer ranges (size.min/max, rotate.min/max, palette weighting by repeating colors) over fixed values.',
              '3. Call roll with count 3–4 and width 512 (384 hosted), then actually look at the images before replying. count × width must stay ≤ 8192 preview pixels.',
              '4. Say what changed and what you see. If it misses the ask, adjust and roll again without asking me first.',
              '5. Keep the recipe and rolls (save defaults to true). Star the keeper with star_roll; list_rolls with starred true is the portfolio.',
              '6. Export with get_roll_image (omit width for the stored PNG, or pass a width for print size). A seed only reproduces with the same recipe revision and its pinned engine, so quote the roll id and seed.',
              '',
              'Rules: never edit stored revisions or fixtures; save a new revision. Tool errors name the exact recipe path to fix. Read docs/recipes.md for fields and docs/guides/first-mvp-image for the worked example.'
            ].join('\n')
          }
        }
      ]
    })
  );

  const inlineStoreName = (recipe: unknown): string => {
    const parsed = parseRecipe(recipe);
    return parsed.name ?? untitledRecipeName(parsed);
  };

  /** Load `recipe.base.rollId` from this store before parse/generate (hosted MCP boundary). */
  const resolveBase = (recipe: unknown): unknown =>
    resolveRecipeBase(recipe, (rollId) => db().getRollScene(rollId));

  /** Inline recipes are written unless the caller passes save=false. Unnamed ones get a stable store name. */
  const resolveRecipe = (input: { recipe?: unknown; name?: string; save: boolean }) => {
    if ((input.recipe === undefined) === (input.name === undefined)) {
      throw new Error('pass exactly one of "recipe" (inline JSON) or "name" (a stored recipe)');
    }
    if (input.name !== undefined) {
      const stored = db().getRevision(input.name);
      return { recipe: stored.recipe, stored, engineVersion: stored.engineVersion };
    }
    const resolved = resolveBase(input.recipe);
    if (input.save) {
      const stored = db().saveRecipe(resolved, { name: inlineStoreName(resolved) }).revision;
      return { recipe: stored.recipe, stored, engineVersion: stored.engineVersion };
    }
    return { recipe: parseRecipe(resolved), stored: undefined, engineVersion: ENGINE_VERSION };
  };

  server.registerTool(
    'list_presets',
    {
      title: 'List preset recipes',
      description:
        'Starting-point recipes to copy and modify. Returns each preset name, description, and full recipe JSON.',
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
      outputSchema: z.object({
        presets: z.array(
          z.object({ name: z.string(), description: z.string().nullable(), recipe: z.unknown() })
        )
      })
    },
    () => result({ presets: listPresets() })
  );

  server.registerTool(
    'validate_recipe',
    {
      title: 'Validate a recipe',
      description:
        'Check a recipe against the schema and the current engine item budget without rendering. Errors name the exact path to fix (e.g. layers[0].designs.fill.color). Warnings flag footguns that still render, such as a contain-fit image that letterboxes under placement.',
      inputSchema: z.object({ recipe: z.unknown().describe('Recipe JSON to check') }),
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
      outputSchema: z.object({
        ok: z.literal(true),
        schemaVersion: z.number(),
        name: z.string().nullable(),
        warnings: z.array(
          z.object({
            path: z.array(z.union([z.string(), z.number()])),
            message: z.string()
          })
        )
      })
    },
    withRecipeErrors(({ recipe }) => {
      const { recipe: parsed, warnings } = validateRecipe(recipe);
      return result({
        ok: true as const,
        schemaVersion: parsed.schemaVersion,
        name: parsed.name ?? null,
        warnings
      });
    })
  );

  server.registerTool(
    'roll',
    {
      title: 'Roll a recipe',
      description: [
        'Generate and render rolls of a recipe and return each as a PNG you can look at.',
        'Pass an inline "recipe" or the "name" of a stored one. Each roll gets a fresh random seed unless "seed" is given (same recipe + seed + pinned engineVersion = same image). Stored recipes generate with that revision\'s pinned engine; inline recipes use this engine.',
        "Lock traits from a stored roll with recipe.base: { rollId, lock, ids? } instead of an inline base.scene (exactly one). The hosted boundary loads that roll's saved scene before generate; rolls saved before engine 2.2.0 have none, and pinned engines before 2.2.0 reject base.",
        'Each roll is saved so it shows up in the hosted /rolls feed. An inline recipe with no "name" is stored as untitled-<hash> of its parsed JSON (same recipe, same name). Pass save=false for a throwaway preview that is not stored. "width" only sizes the preview; stored PNGs stay at full canvas size. Pass parentRollId to store the roll as a child in that roll\'s thread. parentRollId is only kept when save is true.',
        'Every stored roll also comes back with resource_link blocks for its HTTPS PNG and SVG (the same /api/rolls/:id.png and .svg paths as the app); read them with resources/read. A save=false preview has no stored asset, so it has no link.',
        `Response budget: count × width must be ≤ ${MCP_ROLL_PREVIEW_WIDTH_BUDGET} px (for example 8×512 or 4×1024). Larger previews fail with isError; split the request, lower width, or save the rolls and fetch them with get_roll_image.`
      ].join(' '),
      inputSchema: z.object({
        recipe: generationRecipeInput.optional(),
        name: storedName.optional(),
        seed: z.string().min(1).optional().describe('Reproduce one specific roll'),
        count: z.number().int().min(1).max(8).default(1).describe('Number of rolls with fresh seeds'),
        width: previewWidth.default(defaultPreviewWidth),
        save: z
          .boolean()
          .default(true)
          .describe(
            'Store the recipe revision and the rolls. Defaults to true. An inline recipe with no name is stored as untitled-<hash>. Pass false for a preview that is not stored.'
          ),
        parentRollId: z
          .string()
          .min(1)
          .optional()
          .describe(
            'Store this roll as a child of an existing roll. Requires save=true (the default). The parent roll is not changed.'
          )
      }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false
      },
      outputSchema: z.object({
        rolls: z.array(
          z.object({
            seed: z.string(),
            items: z.number(),
            engineVersion: z.string(),
            parentRollId: z.string().nullable(),
            rollId: z.string().optional(),
            recipe: z.string().optional(),
            revision: z.number().optional()
          })
        )
      })
    },
    withRecipeErrors((args) => {
      const previewPixels = args.count * args.width;
      if (previewPixels > MCP_ROLL_PREVIEW_WIDTH_BUDGET) {
        throw new Error(
          `roll response budget exceeded: count × width is ${args.count} × ${args.width} = ${previewPixels} px, over the ${MCP_ROLL_PREVIEW_WIDTH_BUDGET} px budget. Lower count or width and call again, split the rolls across calls, or save them and fetch each with get_roll_image.`
        );
      }
      if (args.seed !== undefined && args.count > 1)
        throw new Error('"seed" reproduces one roll; drop "count" or "seed"');
      if (args.parentRollId !== undefined && !args.save) {
        throw new Error(
          'parentRollId only applies to a stored roll. Drop parentRollId, or leave save at its default (true) so the child is kept.'
        );
      }
      const { recipe, stored: revision, engineVersion } = resolveRecipe(args);
      const stored = args.save ? revision : undefined;

      const rolls = [];
      const images = [];
      const links: ResourceLink[] = [];
      for (let index = 0; index < args.count; index += 1) {
        const seed = args.seed ?? newSeed();
        const scene = generate(recipe, seed, engineVersion);
        const svg = renderSvg(scene);
        const png = renderPng(svg, { width: args.width });
        images.push(image(png));
        const savedRoll = stored
          ? db().addRoll({
              revisionId: stored.revisionId,
              seed,
              engineVersion: scene.engineVersion,
              itemCount: scene.items.length,
              png: args.width === recipe.canvas.width ? png : renderPng(svg),
              pngWidth: recipe.canvas.width,
              scene,
              parentRollId: args.parentRollId
            })
          : undefined;
        if (savedRoll) links.push(rollLink(savedRoll.id, 'png'), rollLink(savedRoll.id, 'svg'));
        const saved = savedRoll
          ? {
              rollId: savedRoll.id,
              recipe: stored?.name,
              revision: stored?.revision,
              parentRollId: savedRoll.parentRollId
            }
          : { parentRollId: null };
        rolls.push({ seed, items: scene.items.length, engineVersion: scene.engineVersion, ...saved });
      }
      return result({ rolls }, images, links);
    })
  );

  const sequenceFrame = z
    .string()
    .min(1)
    .describe(
      `One source frame: raw base64 PNG/JPEG, a data:image/png|jpeg;base64,… URI, or an https URL fetched server-side (SSRF-safe; size and timeout limited). Prefer https URLs for anything that would push the POST body over ${MCP_HTTP_MAX_REQUEST_BODY_BYTES} bytes (4 MiB): inline base64 shares that configured request cap with the JSON.`
    );

  server.registerTool(
    'sequence',
    {
      title: 'Render a same-seed frame sequence',
      description: [
        'Rotoscope source frames through one recipe layer at one seed and one exact engine pin (required; no fallback to the latest engine).',
        `Mirrors CLI \`triangle sequence\`. Frames are ephemeral PNGs (or one GIF when encode=gif) plus a sequence.json-shaped manifest; they are not saved as rolls.`,
        "recipe.base may be { rollId, lock, ids? } instead of { scene } (exactly one): the boundary loads that stored roll's saved scene before generate.",
        `Hosted transport cap: createHttpHandler sets maxRequestBodySize to ${MCP_HTTP_MAX_REQUEST_BODY_BYTES} bytes (4 MiB). A single POST /mcp body over that gets 413 before this tool runs. Inline base64 frames and the JSON around them share that budget (base64 is 4/3 the decoded size; realistically about 3 MiB of decoded inline frames), so a request that would fit the decoded caps below can still get 413. Send https URL frames instead: the server fetches them, so they do not count toward the body. Stored frame references are planned in PAT-88.`,
        `Pass "frames" as an array of base64 PNG/JPEG, data URIs, or https URLs (max ${HOSTED_SEQUENCE_FRAME_CAP}; per-frame max ${HOSTED_SEQUENCE_FRAME_MAX_BYTES} bytes decoded; total max ${HOSTED_SEQUENCE_TOTAL_MAX_BYTES} bytes decoded). The 32 MiB decoded total applies to https URL frames fetched outside the body; inline frames are limited by the 4 MiB request cap first.`,
        `Output budget: rendered PNG frames (or the one GIF) may total at most ${HOSTED_SEQUENCE_OUTPUT_MAX_BYTES} bytes. Over that, the call fails with isError; send fewer frames, use a smaller canvas, or use encode "gif".`,
        'Refuse recipes that use placement.action "retry" (same message as the CLI). MP4 is not available on the hosted tool.'
      ].join(' '),
      inputSchema: z.object({
        recipe: generationRecipeInput.optional(),
        name: storedName.optional(),
        seed: z.string().min(1).describe('Seed locked across every frame'),
        engineVersion: z
          .string()
          .min(1)
          .describe('Exact retained engine SemVer. Required; no fallback to the latest engine'),
        frames: z
          .array(sequenceFrame)
          .min(1)
          .max(HOSTED_SEQUENCE_FRAME_CAP)
          .describe(
            `Source frames in order (1–${HOSTED_SEQUENCE_FRAME_CAP}). Inline base64/data-URI frames must fit under the hosted ${MCP_HTTP_MAX_REQUEST_BODY_BYTES}-byte (4 MiB) request body with the rest of the JSON; use https URLs for larger sets (decoded caps still apply).`
          ),
        layer: z.number().int().min(0).default(0).describe('Layer whose designs.image receives each frame'),
        fps: z
          .number()
          .min(1)
          .max(30)
          .default(DEFAULT_SEQUENCE_FPS)
          .describe('Frames per second stored in the manifest (1–30)'),
        encode: z
          .enum(['none', 'gif'])
          .default('none')
          .describe('none returns each frame PNG; gif returns one animated GIF (gifenc) instead'),
        chainBase: z
          .enum(['first', 'previous'])
          .optional()
          .describe(
            'Lock later frames to frame 0 (first) or the previous frame (previous). Requires lock. Engine 2.2.0+.'
          ),
        lock: z
          .array(z.enum(['position', 'size', 'rotation', 'fill', 'stroke', 'line']))
          .min(1)
          .optional()
          .describe('Traits to pin when chainBase is set (engine 2.2.0+)')
      }),
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: true
      },
      outputSchema: z.object({
        manifest: z.object({
          seed: z.string(),
          engineVersion: z.string(),
          fps: z.number(),
          layer: z.number(),
          input: z.literal('inline'),
          frameCount: z.number(),
          sourceFrameCount: z.number(),
          truncated: z.boolean(),
          sourceFrameHashAlgorithm: z.literal('sha256'),
          frames: z.array(
            z.object({
              index: z.number(),
              seed: z.string(),
              engineVersion: z.string(),
              fps: z.number(),
              sourceFrameHash: z.string(),
              file: z.string()
            })
          )
        }),
        encode: z.enum(['none', 'gif'])
      })
    },
    withRecipeErrors(async (args) => {
      try {
        assertReleasedEngine(args.engineVersion);
        assertSequenceFps(args.fps, { min: 1, max: 30 });
        if ((args.recipe === undefined) === (args.name === undefined)) {
          throw new Error('pass exactly one of "recipe" (inline JSON) or "name" (a stored recipe)');
        }
        if ((args.chainBase === undefined) !== (args.lock === undefined)) {
          throw new Error('pass both chainBase and lock together, or neither');
        }
        const recipe =
          args.name !== undefined
            ? db().getRevision(args.name).recipe
            : parseRecipe(resolveBase(args.recipe));
        const sources = await resolveSequenceFrames(args.frames);
        const rendered = runSequenceFromFrames({
          frames: sources,
          recipe,
          seed: args.seed,
          engineVersion: args.engineVersion,
          layer: args.layer,
          fps: args.fps,
          input: 'inline',
          sourceFrameCount: sources.length,
          truncated: false,
          chainBase: args.chainBase,
          lock: args.lock,
          maxOutputBytes: args.encode === 'none' ? HOSTED_SEQUENCE_OUTPUT_MAX_BYTES : undefined
        });
        const structured = { manifest: rendered.manifest, encode: args.encode };
        if (args.encode === 'gif') {
          const gif = encodeGifBytes({ frames: rendered.framePngs, fps: args.fps });
          assertSequenceOutputBudget(gif.length);
          return result(structured, [image(gif, 'image/gif')]);
        }
        return result(
          structured,
          rendered.framePngs.map((png) => image(png))
        );
      } catch (error) {
        if (error instanceof SequenceFrameError) throw new Error(error.message);
        throw error;
      }
    })
  );

  server.registerTool(
    'save_recipe',
    {
      title: 'Save a recipe',
      description:
        'Save a recipe as a new revision under its name, pinned to this engine. Recipe JSON does not contain engineVersion; the pin is store metadata (export then save elsewhere pins that host current engine). A hosted base.rollId is resolved to its stored scene before saving. Saving identical JSON is a no-op (created=false, pin unchanged). Revisions are never overwritten.',
      inputSchema: z.object({
        recipe: generationRecipeInput,
        name: z.string().min(1).optional().describe('Stored name; defaults to the recipe "name" field')
      }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false
      },
      outputSchema: z.object({
        name: z.string(),
        recipeId: z.string(),
        revision: z.number(),
        engineVersion: z.string(),
        created: z.boolean()
      })
    },
    withRecipeErrors(({ recipe, name }) => {
      const { revision, created } = db().saveRecipe(resolveBase(recipe), { name });
      return result({
        name: revision.name,
        recipeId: revision.recipeId,
        revision: revision.revision,
        engineVersion: revision.engineVersion,
        created
      });
    })
  );

  server.registerTool(
    'list_recipes',
    {
      title: 'List stored recipes',
      description: [
        'Stored recipes, most recently updated first, with their latest revision number.',
        `Paged: pass "limit" (1–${MCP_LIST_MAX_LIMIT}) and the previous response's opaque "nextCursor" as "cursor" until nextCursor is null. An invalid or tampered cursor returns isError.`
      ].join(' '),
      inputSchema: z.object({
        cursor: listCursor.optional(),
        limit: z.number().int().min(1).max(MCP_LIST_MAX_LIMIT).default(MCP_LIST_DEFAULT_LIMIT)
      }),
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
      outputSchema: z.object({
        recipes: z.array(
          z.object({ id: z.string(), name: z.string(), revision: z.number(), updatedAt: z.string() })
        ),
        nextCursor: z.string().nullable()
      })
    },
    ({ cursor, limit }) => result(db().listRecipePage({ cursor, limit }))
  );

  server.registerTool(
    'get_recipe',
    {
      title: 'Get a stored recipe',
      description:
        'Return a stored recipe revision exactly as saved (latest unless "revision" is given), including its pinned engineVersion.',
      inputSchema: z.object({ name: storedName, revision: z.number().int().min(1).optional() }),
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
      outputSchema: z.object({
        name: z.string(),
        revision: z.number(),
        engineVersion: z.string(),
        recipe: z.unknown()
      })
    },
    withRecipeErrors(({ name, revision }) => {
      const stored = db().getRevision(name, revision);
      return result({
        name: stored.name,
        revision: stored.revision,
        engineVersion: stored.engineVersion,
        recipe: stored.json
      });
    })
  );

  server.registerTool(
    'list_rolls',
    {
      title: 'List stored rolls',
      description: [
        'Stored rolls, newest first, including children. parentRollId is null when the roll starts a thread. Filter by recipe and/or starred.',
        `Paged: pass "limit" (1–${MCP_LIST_MAX_LIMIT}) and the previous response's opaque "nextCursor" as "cursor" until nextCursor is null. Cursors work the same over stdio and hosted HTTP; an invalid or tampered cursor returns isError.`
      ].join(' '),
      inputSchema: z.object({
        name: storedName.optional(),
        starred: z.boolean().optional(),
        cursor: listCursor.optional(),
        limit: z.number().int().min(1).max(MCP_LIST_MAX_LIMIT).default(MCP_LIST_DEFAULT_LIMIT)
      }),
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
      outputSchema: z.object({ rolls: z.array(rollRow), nextCursor: z.string().nullable() })
    },
    ({ name, starred, cursor, limit }) => result(db().listRollPage({ recipe: name, starred, cursor, limit }))
  );

  server.registerTool(
    'star_roll',
    {
      title: 'Star or unstar a roll',
      description: 'Mark a stored roll as a keeper (starred=true) or remove the mark.',
      inputSchema: z.object({ rollId: z.string().min(1), starred: z.boolean().default(true) }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false
      },
      outputSchema: rollRow
    },
    ({ rollId, starred }) => result(db().setStarred(rollId, starred))
  );

  server.registerTool(
    'get_roll_image',
    {
      title: 'Show a stored roll',
      description:
        'Return the PNG stored with a roll plus resource_link blocks for its HTTPS PNG and SVG at /api/rolls/:id.png and .svg (read either with resources/read). Pass "width" to re-render at another size from its recipe revision and seed using the roll\'s exact pinned engine. A missing engine fails with isError (omit width to retrieve stored PNG). This does not upgrade or rewrite the stored roll.',
      inputSchema: z.object({ rollId: z.string().min(1), width: previewWidth.optional() }),
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
      outputSchema: rollRow
    },
    withRecipeErrors(({ rollId, width }) => {
      const { roll, png } = db().getRollPng(rollId);
      const links = [rollLink(rollId, 'png'), rollLink(rollId, 'svg')];
      if (width === undefined || width === roll.pngWidth) return result(roll, [image(png)], links);
      const { recipe } = db().getRevision(roll.recipe, roll.revision);
      const scene = generatePinned(recipe, roll.seed, roll.engineVersion, {
        rollId,
        width,
        recoveryHint: MCP_RERENDER_RECOVERY_HINT
      });
      return result(roll, [image(renderPng(renderSvg(scene), { width }))], links);
    })
  );

  server.registerTool(
    'upgrade_recipe',
    {
      title: 'Upgrade a recipe revision to another engine',
      description:
        'Copy a stored recipe revision onto a new revision pinned to a retained engine (default: this engine). The original revision is unchanged. Calling again with the same source JSON and target pin returns the existing copy (created=false). Does not create rolls. schemaVersion is not changed. Recipe JSON stays portable and does not gain engineVersion.',
      inputSchema: z.object({
        name: storedName,
        revision: z.number().int().min(1).optional(),
        engineVersion: z.string().min(1).default(ENGINE_VERSION).describe('Target retained engine SemVer')
      }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false
      },
      outputSchema: z.object({
        name: z.string(),
        originalRevision: z.number(),
        originalEngineVersion: z.string(),
        revision: z.number(),
        engineVersion: z.string(),
        created: z.boolean()
      })
    },
    withRecipeErrors(({ name, revision, engineVersion }) => {
      assertReleasedEngine(engineVersion);
      const upgraded = db().upgradeRevision(name, { revision, engineVersion });
      return result({
        name: upgraded.revision.name,
        originalRevision: upgraded.original.revision,
        originalEngineVersion: upgraded.original.engineVersion,
        revision: upgraded.revision.revision,
        engineVersion: upgraded.revision.engineVersion,
        created: upgraded.created
      });
    })
  );

  server.registerTool(
    'upgrade_roll',
    {
      title: 'Upgrade a roll to another engine',
      description:
        'Re-roll a stored roll with a retained engine into a new child roll (default: this engine), creating a new revision when the source pin differs. The new roll keeps the source seed and sets parentRollId to the source. The original revision, roll, seed, pin, and PNG are unchanged.',
      inputSchema: z.object({
        rollId: z.string().min(1),
        engineVersion: z.string().min(1).default(ENGINE_VERSION).describe('Target retained engine SemVer')
      }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false
      },
      outputSchema: z.object({
        originalRollId: z.string(),
        originalRevision: z.number(),
        originalEngineVersion: z.string(),
        rollId: z.string(),
        recipe: z.string(),
        revision: z.number(),
        engineVersion: z.string(),
        createdRevision: z.boolean(),
        seed: z.string(),
        parentRollId: z.string().nullable()
      })
    },
    withRecipeErrors(({ rollId, engineVersion }) => {
      assertReleasedEngine(engineVersion);
      const { roll: source } = db().getRollPng(rollId);
      const sourceRevision = db().getRevision(source.recipe, source.revision);
      const scene = generate(sourceRevision.recipe, source.seed, engineVersion);
      const png = renderPng(renderSvg(scene));
      const upgraded = db().upgradeRoll({
        rollId,
        engineVersion: scene.engineVersion,
        itemCount: scene.items.length,
        png,
        pngWidth: sourceRevision.recipe.canvas.width,
        scene
      });
      return result(
        {
          originalRollId: source.id,
          originalRevision: source.revision,
          originalEngineVersion: source.engineVersion,
          rollId: upgraded.roll.id,
          recipe: upgraded.roll.recipe,
          revision: upgraded.revision.revision,
          engineVersion: upgraded.roll.engineVersion,
          createdRevision: upgraded.createdRevision,
          seed: upgraded.roll.seed,
          parentRollId: upgraded.roll.parentRollId
        },
        [image(png)]
      );
    })
  );

  const paletteRow = z.object({
    id: z.string(),
    kind: z.literal('palette'),
    name: z.string(),
    colors: z.array(z.string()),
    createdAt: z.string(),
    updatedAt: z.string(),
    linkCount: z.number()
  });
  const paletteColors = z
    .array(z.string().regex(/^#[0-9a-fA-F]{6}$/, 'expected a #rrggbb color'))
    .min(1)
    .describe('Ordered #rrggbb list copied into designs.palette');
  const applyMode = z
    .enum(['copy', 'link'])
    .default('copy')
    .describe(
      'copy (default): unlinked snapshot into the layer palette. link: also keep a live reference outside the recipe schema so later palette edits can push new revisions; already-saved rolls stay on their old hex snapshot.'
    );

  server.registerTool(
    'list_palettes',
    {
      title: 'List named palettes',
      description:
        'Saved named palettes (saved designs v1, kind palette). Colors are #rrggbb lists. Live links to recipe layers are counted but stored outside recipe JSON.',
      inputSchema: z.object({}),
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
      outputSchema: z.object({ palettes: z.array(paletteRow) })
    },
    () => result({ palettes: db().savedDesigns.listPalettes() })
  );

  server.registerTool(
    'get_palette',
    {
      title: 'Get a named palette',
      description: 'Return one saved named palette by name or id.',
      inputSchema: z.object({ name: z.string().min(1).describe('Palette name or id') }),
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
      outputSchema: paletteRow
    },
    ({ name }) => result(db().savedDesigns.getPalette(name))
  );

  server.registerTool(
    'save_palette',
    {
      title: 'Save a named palette',
      description:
        'Create or overwrite a named palette. Overwrite propagates new colors into every live-linked recipe layer as a new revision; already-saved rolls keep their old snapshotted hex list.',
      inputSchema: z.object({
        name: z.string().min(1).describe('Palette name'),
        colors: paletteColors
      }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false
      },
      outputSchema: z.object({
        palette: paletteRow,
        created: z.boolean(),
        propagated: z.array(
          z.object({
            recipe: z.string(),
            layerIndex: z.number(),
            revision: z.number(),
            created: z.boolean()
          })
        )
      })
    },
    ({ name, colors }) => {
      const saved = db().savedDesigns.savePalette({ name, colors });
      return result({
        palette: saved.palette,
        created: saved.created,
        propagated: saved.propagated.map((row) => ({
          recipe: row.recipe,
          layerIndex: row.layerIndex,
          revision: row.revision,
          created: row.created
        }))
      });
    }
  );

  server.registerTool(
    'rename_palette',
    {
      title: 'Rename a named palette',
      description: 'Rename a saved named palette. Live links stay attached by id.',
      inputSchema: z.object({
        name: z.string().min(1).describe('Current palette name or id'),
        newName: z.string().min(1).describe('New palette name')
      }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false
      },
      outputSchema: paletteRow
    },
    ({ name, newName }) => result(db().savedDesigns.renamePalette(name, newName))
  );

  server.registerTool(
    'delete_palette',
    {
      title: 'Delete a named palette',
      description:
        'Delete a saved named palette and its live links. Linked recipes keep their last snapshotted designs.palette colors.',
      inputSchema: z.object({ name: z.string().min(1).describe('Palette name or id') }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: true,
        openWorldHint: false
      },
      outputSchema: z.object({ deleted: z.boolean(), name: z.string() })
    },
    ({ name }) => {
      db().savedDesigns.deletePalette(name);
      return result({ deleted: true, name });
    }
  );

  server.registerTool(
    'apply_palette',
    {
      title: 'Apply a named palette to a recipe layer',
      description:
        "Copy a named palette into a stored recipe layer's designs.palette (new revision when colors change). mode=copy (default) is an unlinked snapshot; mode=link also stores a live reference outside the recipe schema so later palette edits can update the layer. Already-saved rolls are never rewritten.",
      inputSchema: z.object({
        name: z.string().min(1).describe('Palette name or id'),
        recipe: storedName,
        layerIndex: z.number().int().min(0).default(0),
        mode: applyMode
      }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false
      },
      outputSchema: z.object({
        palette: paletteRow,
        recipe: z.string(),
        recipeId: z.string(),
        layerIndex: z.number(),
        mode: z.enum(['copy', 'link']),
        revision: z.number(),
        engineVersion: z.string(),
        created: z.boolean(),
        colors: z.array(z.string())
      })
    },
    ({ name, recipe, layerIndex, mode }) =>
      result(
        db().savedDesigns.applyPalette({
          palette: name,
          recipe,
          layerIndex,
          mode
        })
      )
  );

  return server;
}
