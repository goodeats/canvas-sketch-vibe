import {
  CURRENT_SCHEMA_VERSION,
  EXPORT_WIDTH_MAX,
  EXPORT_WIDTH_MIN,
  parseRecipe,
  type Recipe,
  recipeV1
} from '@canvas-sketch-vibe/triangle-core';
import type { StoredRevision } from '@canvas-sketch-vibe/triangle-core/store';
import type { McpServer, ResourceLink } from '@modelcontextprotocol/server';
import { z } from 'zod';
import type { AppStore } from '../../../server/persistence/index.js';
import { callerFacingMessage, isMcpCallerFacingError, noteMcpCallerError } from './mcp-caller-error.js';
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

export type ImageBlock = { type: 'image'; data: string; mimeType: 'image/png' | 'image/gif' };

export const image = (bytes: Buffer, mimeType: ImageBlock['mimeType'] = 'image/png'): ImageBlock => ({
  type: 'image',
  data: bytes.toString('base64'),
  mimeType
});

export function result<T extends object>(
  structured: T,
  images: ImageBlock[] = [],
  links: ResourceLink[] = []
) {
  return {
    content: [{ type: 'text' as const, text: JSON.stringify(structured) }, ...images, ...links],
    structuredContent: structured
  };
}

/** Canonical origin for links the API exposes over HTTPS; never includes a path or trailing slash. */
export function canonicalBaseUrl(value: string | undefined): string {
  if (!value) return LOCAL_PUBLIC_BASE_URL;
  try {
    const { origin } = new URL(value);
    return origin === 'null' ? LOCAL_PUBLIC_BASE_URL : origin;
  } catch {
    return LOCAL_PUBLIC_BASE_URL;
  }
}

export function rollAssetUrl(baseUrl: string, rollId: string, format: 'png' | 'svg'): string {
  return `${baseUrl}/api/rolls/${encodeURIComponent(rollId)}.${format}`;
}

/**
 * Re-throw a cancelled MCP request's AbortSignal as an AbortError so the SDK can
 * stop the tool without wrapping it as a RecipeError.
 */
export function throwIfAborted(signal?: AbortSignal): void {
  if (!signal?.aborted) return;
  if (signal.reason instanceof Error) throw signal.reason;
  throw new DOMException('This operation was aborted', 'AbortError');
}

function isAbortError(error: unknown): boolean {
  return (
    (error instanceof Error && error.name === 'AbortError') ||
    (typeof DOMException !== 'undefined' && error instanceof DOMException && error.name === 'AbortError')
  );
}

function toolErrorResult(message: string) {
  return {
    content: [{ type: 'text' as const, text: message }],
    isError: true as const
  };
}

/**
 * Wrap a tool callback so caller-facing failures (`RecipeError`, `StoreError`,
 * `McpCallerError`, fetch/size/not-found) become `isError: true` results instead of
 * thrown exceptions. That keeps Sentry's MCP instrumentation from reporting expected
 * upstream/validation mistakes (PAT-490). Real faults still throw. Forwards the SDK
 * handler context (including `AbortSignal`) as the second argument.
 */
export function withRecipeErrors<A, C, R>(handler: (args: A, ctx: C) => R): (args: A, ctx: C) => R {
  return (args, ctx) => {
    const reject = (error: unknown): never | ReturnType<typeof toolErrorResult> => {
      if (isAbortError(error)) throw error;
      if (isMcpCallerFacingError(error)) {
        noteMcpCallerError(error);
        return toolErrorResult(callerFacingMessage(error));
      }
      throw error;
    };
    try {
      const out = handler(args, ctx);
      if (out instanceof Promise) {
        return out.catch((error: unknown) => reject(error)) as R;
      }
      return out;
    } catch (error) {
      return reject(error) as R;
    }
  };
}

// Advertise the full recipe JSON Schema to the model but pass the JSON through untouched: parseRecipe
// validates it (any supported schemaVersion, readable errors) and the store saves it exactly as given.
type JsonSchemaObject = Record<string, unknown>;
const { $schema: _, ...recipeJsonSchema } = z.toJSONSchema(recipeV1, {
  io: 'input'
}) as JsonSchemaObject;

export { recipeJsonSchema };
export const recipeDescription = `Optional designs.template accepts {shape:"nested-triangle",params:{count:3,inset:0.7}}, {shape:"chevron",params:{thickness:0.4}} or {shape:"regular-polygon",params:{sides:6}} from engine 2.21.0. Triangle recipe JSON (schemaVersion ${CURRENT_SCHEMA_VERSION}). Start from list_presets. Engine 2.20.0+ designs.layout accepts style "flow" with count, field (noise, radial, linear or wave), strength, steps, stepSize and alignToTangent (omit rotate for alignment). Engine 2.17.0+ layers[].region clips SVG/PNG after layout in canvas percentages (0–100), intersecting frame clips. Examples: {shape:'inset',margin:5}, {shape:'circle',x:50,y:50,radius:40} (radius relative to shorter side), {shape:'ellipse',x:50,y:50,rx:40,ry:25}, {shape:'polygon',points:[[50,0],[100,100],[0,100]]} (3–256 points), {shape:'band',axis:'y',start:20,end:40} (x for vertical). Add invert:true to keep the outside. Every roll re-randomizes positions, sizes, colors, rotations, and (when line.width is {min, max}) stroke widths within the ranges the recipe allows. Rotation turns the apex clockwise from up (degrees or compass N..NW). Equilateral triangles have 3-fold symmetry, so only rotation mod 120° is visible and the largest apparent tilt is 30° (NE looks like an inverted triangle tilted ~15°); prefer 15, 30, or 90 for an obvious tilt, and pair with a non-symmetric cue for a readable direction. line.width is a fixed number or {min, max} (engine 1.6.0; older pins accept only a number). Fill and stroke basis "range" (engine 1.7.0) samples each triangle on the OKLCH segment from \`from\` to \`to\` using seed:layerN:fill or seed:layerN:stroke; older pins reject it. Fill basis "match-stroke" copies that sampled stroke when the hex is in colors; a range stroke is copied for every triangle (engine 2.0.0). designs.placement (engine 2.1.0) skips or retries a triangle whose sampled points match a pixel condition on designs.image (color ΔE, a channel range, or alpha). when describes the pixels to avoid; invert: true flips it. Default sample is the centre; engine 2.4.0 adds sample centroid|vertices|all (older pins reject sample). Engine 2.4.0 treats contain letterbox samples as transparent alpha 0. skip drops a match. retry draws a new position in the layer frame from seed:layerN:placement, up to maxAttempts (default 4; prefer 8–16 for half-frame subjects). Older pins reject placement. designs.tone (engine 2.3.0) darkens or brightens fill/stroke OKLCH lightness where the same pixel condition matches (shift or proportional; no RNG). Embedded PNGs are capped at 512 KiB decoded (engine 2.3.0+; older pins keep the base64-character cap). designs.fields (engine 2.5.0) samples a noise, radial, linear, or wave field at each triangle centre; target "size" sets the side in designs.size units (clamped to min/max, then format/basis), target "rotation" sets the angle in degrees clockwise from up (absolute, replacing the rotate draw), target "colour" shifts fill OKLCH lightness by the sampled value through tone's shift mapping, and target "density" is a keep probability clamped to 0..1 that culls triangles after placement using one draw per slot from seed:layerN:field. Older pins reject fields. Engine 2.14.0 wave fields accept easing: "smootherstep" to flatten the wave near its peaks and troughs. Advance phase from 0 to 1 at a fixed seed to loop a size wave on a pinned grid. Pins before 2.14.0 reject wave easing. Layout (engine 2.6.0): "grid" rows × columns and "tessellate" mesh give triangle N a stable cell index across frames and, at jitter 0, across seeds; the optional layout "jitter" (0..1, omitted = 0) blends the cell centre toward a seeded random point inside the layer frame and is drawn from seed:layerN:position only when greater than 0. Colours, size, rotation, and fields stay seeded. Old pins reject jitter. Engine 2.16.0: Grid, tessellate and Sierpinski layouts can skip cells with skipRatio (0–1, default 0). Set the same skipSeed string and ratio on matching layouts to share gaps across layers and rolls. Omit skipSeed to vary gaps by roll and layer. Tessellate fixes rotation to defined 0 (compass N is accepted as 0). Engine 2.8.0 clips framed tessellate layers to the layer frame so edge tiles do not spill past it; unframed tessellate and other layouts stay canvas-clipped only. Engine 2.9.0 optional tessellate layout "angle" (degrees or compass, N=0) rotates the whole lattice about the layer frame centre; tiles generate over the rotated frame AABB then clip. Older pins reject angle. Engine 2.15.0 layout style "sierpinski" is a classic gasket: one equilateral root fitted to the layer frame, depth-first cells (top, bottom-left, bottom-right), item count 3^depth (depth default 4; depth above 11 exceeds the 200k budget). It fixes side and rotation like tessellate and draws no layout RNG. Pins before 2.15.0 reject it. Engine 2.10.0 optional layers[].transform.rotate (degrees or compass, N=0) rotates any layout about the layer frame centre; filling layouts generate over the rotated frame AABB then clip. Layer rotate adds to tessellate layout.angle; per-item designs.rotate is local in the rotated frame (final = localRotation + transform.rotate). Older pins reject transform.rotate. Engine 2.11.0 optional designs.fills and designs.strokes are paint lists (1–8, index 0 on the bottom). Each paint has opacity (0–1, omitted = 1), hidden, and an optional id. Hidden paints and basis "none" are skipped. Set the matching singular slot to {basis:"none"} when a list is present. Each paint draws from seed:layerN:fill:<id|index>, seed:layerN:stroke:<id|index>, or seed:layerN:line:<id|index>. Omit every id to key by array index (append and hide stay put; reorder follows the index). Set id on every paint to keep streams across a reorder. One triangle is inset by the widest visible stroke; each visible paint is its own polygon. match-stroke copies the topmost visible stroke. tone shifts every paint of a targeted role. A colour field applies one lightness offset to every fill. The 200,000 item budget and Lab's 20,000 live-preview ceiling count visible paint polygons; a singular fill plus stroke stays one polygon. Older pins reject the lists. Engine 2.12.0 optional designs.layouts, sizes, palettes, rotates, lines, tones, placements, and images are single-valued design lists (1–8, index 0 on the bottom). Each entry may set id, label, and hidden. The topmost visible entry wins and replaces that singular field; hidden entries stay in the recipe and do not change RNG streams or output. When every entry is hidden the singular field is used. Paint lists keep bottom-to-top stacking. fields stays a multi-target list, not variants. Older pins reject these lists. Engine 2.13.0 palette entries may be \`#rrggbb\` (weight 1) or \`{ color, weight }\` with a positive finite weight in singular \`palette\` and stacked \`palettes[].colors\`. palette-random (fills and strokes, including paint lists) picks by cumulative weight with one RNG draw so equal-weight / plain-hex palettes stay byte-identical to 2.12.0; palette-selected and palette-loop* use color order and ignore weights. Pins before 2.13.0 reject object entries. Presets: sierpinski-depth-0, sierpinski-depth-3, sierpinski-palette-loop, placement-skip-quadrant, placement-retry-subject, placement-sample-vertices, tone-darken-quadrant, grid-jitter, tessellate-jitter, tessellate-framed, tessellate-angle-0, tessellate-angle-ne, tessellate-angle-17, layer-rotate-grid-0, layer-rotate-grid-45, layer-rotate-grid-17, layer-rotate-tessellate-0, layer-rotate-tessellate-45, layer-rotate-tessellate-17, layer-rotate-scatter-0, layer-rotate-scatter-45, layer-rotate-scatter-17, paint-stack, design-stack, weighted-palette.`;

/**
 * Generating tools also accept `base.rollId` (PAT-139): the store/API boundary loads that
 * roll's saved scene and hands generate the canonical inline `base.scene`.
 */
export function withBaseRollId(schema: JsonSchemaObject): JsonSchemaObject {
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

export const generationRecipeInput = z.unknown().meta({
  ...withBaseRollId(recipeJsonSchema),
  description: `${recipeDescription} This tool also accepts recipe.base: { rollId, lock, ids? } instead of { scene }: the boundary loads that stored roll's saved scene (engine 2.2.0+).`
});
export const storedName = z.string().min(1).describe('Name (or id) of a stored recipe; see list_recipes');
export const previewWidth = z
  .number()
  .int()
  .min(EXPORT_WIDTH_MIN)
  .max(EXPORT_WIDTH_MAX)
  .describe('PNG width in pixels (height keeps the canvas aspect ratio)');
export const listCursor = z
  .string()
  .min(1)
  .describe('Opaque cursor from a previous response nextCursor. Omit for the first page.');

export const rollRow = z.object({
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

export type ResolvedRecipe = {
  recipe: Recipe;
  stored: StoredRevision | undefined;
  engineVersion: string;
};

/** Shared store/URL helpers wired once in `createServer` and passed into each tool group. */
export type ToolContext = {
  batchRetryAfter?: () => Promise<number>;
  db: () => AppStore;
  defaultPreviewWidth: number;
  publicBaseUrl: string;
  rollLink: (rollId: string, format: 'png' | 'svg') => ResourceLink;
  resolveBase: (recipe: unknown) => unknown;
  resolveRecipe: (input: { recipe?: unknown; name?: string; save: boolean }) => ResolvedRecipe;
  /** Hosted GIF upload / retile artifact store (PAT-485). */
  artifacts?: import('../../../server/services/mcp-artifact-store.js').McpArtifactStore;
  /**
   * HMAC secret for short-lived private GIF URLs (SESSION_SECRET, else MCP_BEARER_TOKEN).
   * When unset, private `gifUrl` stays owner-session-only.
   */
  artifactSignSecret?: string;
};

export type RegisterTools = (server: McpServer, ctx: ToolContext) => void;

export function inlineStoreName(recipe: unknown): string {
  const parsed = parseRecipe(recipe);
  return parsed.name ?? untitledRecipeName(parsed);
}
