import {
  assertReleasedEngine,
  ENGINE_VERSION,
  engineVersionAtLeast,
  parseRecipe,
  type Recipe
} from '@canvas-sketch-vibe/triangle-core';
import {
  assertSequenceFps,
  assertSequenceLayers,
  assertSequenceOutputBudget,
  clampGifDelayMs,
  DEFAULT_SEQUENCE_FPS,
  encodeGifBytes,
  HOSTED_SEQUENCE_FRAME_CAP,
  HOSTED_SEQUENCE_OUTPUT_MAX_BYTES,
  HOSTED_SEQUENCE_TOTAL_MAX_BYTES,
  RETILE_GIF_FPS_MAX,
  resolveGifEncodeDelaysMs,
  runSequenceFromFrames
} from '@canvas-sketch-vibe/triangle-core/sequence';
import { z } from 'zod';
import { assertGifMagic, decodeGifFrames, GifDecodeError } from '../../../../server/services/decode-gif.js';
import {
  MCP_ARTIFACT_SIGNED_TTL_SECONDS,
  signedArtifactGifUrl
} from '../../../../server/services/mcp-artifact-access.js';
import {
  MCP_UPLOAD_MAX_BYTES,
  type McpArtifactStore
} from '../../../../server/services/mcp-artifact-store.js';
import { removeBackgroundFromPng } from '../../../../server/services/remove-background.js';
import { McpCallerError, runCallerAssert } from '../mcp-caller-error.js';
import { createRetileAnimateMapper, type RetileAnimateEntry } from '../retile-animate.js';
import { assertRetileCostBudget, RETILE_GIF_MAX_TRIANGLE_FRAMES } from '../retile-cost.js';
import { SafeFetchError, safeHttpsFetch } from '../safe-https-fetch.js';
import {
  generationRecipeInput,
  MCP_HTTP_MAX_REQUEST_BODY_BYTES,
  type RegisterTools,
  result,
  rollAssetUrl,
  storedName,
  throwIfAborted,
  withRecipeErrors
} from '../server-helpers.js';

const GIF_ACCEPT = 'image/gif,image/*,*/*';

/** Descriptive UA so CDNs that reject empty/default agents (e.g. Wikimedia) still serve GIFs. */
export const RETILE_GIF_USER_AGENT = 'traingles-retile/1.0 (+https://traingles.com)';

/** 1×1 PNG used only so pixel/placement/tone recipes validate before frames are injected. */
const RETILE_PLACEHOLDER_PNG_URI =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

function isGifContentType(value: string | null): boolean {
  if (!value) return false;
  const type = value.split(';', 1)[0]?.trim().toLowerCase() ?? '';
  return type === 'image/gif' || type === 'application/octet-stream';
}

function layerHasUsableImage(designs: Record<string, unknown>): boolean {
  if (designs.image !== undefined) return true;
  const images = designs.images;
  if (!Array.isArray(images)) return false;
  return images.some(
    (entry) =>
      entry !== null &&
      typeof entry === 'object' &&
      !Array.isArray(entry) &&
      (entry as { hidden?: unknown }).hidden !== true
  );
}

/**
 * Inject a tiny placeholder `designs.image` on each target layer when missing so
 * fill/stroke `pixel`, placement, and tone recipes validate before frame injection.
 * Real GIF frames overwrite this in `runSequenceFromFrames`.
 */
export function ensureRetileLayerImage(recipe: unknown, layer: number): unknown {
  return ensureRetileLayerImages(recipe, [layer]);
}

export function ensureRetileLayerImages(recipe: unknown, layersToFill: readonly number[]): unknown {
  if (recipe === null || typeof recipe !== 'object' || Array.isArray(recipe)) return recipe;
  const layers = (recipe as { layers?: unknown }).layers;
  if (!Array.isArray(layers)) return recipe;
  const targets = new Set(layersToFill);
  let changed = false;
  const nextLayers = layers.map((candidate, index) => {
    if (!targets.has(index)) return candidate;
    if (candidate === null || typeof candidate !== 'object' || Array.isArray(candidate)) return candidate;
    const designs = (candidate as { designs?: unknown }).designs;
    if (designs === null || typeof designs !== 'object' || Array.isArray(designs)) return candidate;
    if (layerHasUsableImage(designs as Record<string, unknown>)) return candidate;
    changed = true;
    return {
      ...(candidate as Record<string, unknown>),
      designs: {
        ...(designs as Record<string, unknown>),
        image: {
          source: { type: 'data-uri', uri: RETILE_PLACEHOLDER_PNG_URI },
          fit: 'cover'
        }
      }
    };
  });
  if (!changed) return recipe;
  return {
    ...(recipe as Record<string, unknown>),
    layers: nextLayers
  };
}

/** Resolve `layers` vs `layer`. Defaults to `[0]`. Passing both is an error. */
export function resolveRetileTargetLayers(input: { layer?: number; layers?: number[] }): number[] {
  if (input.layers !== undefined && input.layer !== undefined) {
    throw new McpCallerError('triangle retile_gif: pass "layers" or "layer", not both');
  }
  if (input.layers !== undefined) {
    if (input.layers.length === 0) {
      throw new McpCallerError('triangle retile_gif: layers must list at least one layer index');
    }
    const seen = new Set<number>();
    for (const index of input.layers) {
      if (!Number.isInteger(index) || index < 0) {
        throw new McpCallerError(
          `triangle retile_gif: layers index ${String(index)} must be a non-negative integer`
        );
      }
      if (seen.has(index)) {
        throw new McpCallerError(`triangle retile_gif: layers contains duplicate index ${index}`);
      }
      seen.add(index);
    }
    return [...input.layers];
  }
  return [input.layer ?? 0];
}

export function prepareRetileRecipe(
  recipe: Recipe,
  listed: readonly number[],
  engineVersion: string = ENGINE_VERSION
): {
  recipe: Recipe;
  injectLayers: number[];
} {
  const originalOrder = [...listed].sort((a, b) => a - b);
  for (const index of originalOrder) {
    if (!Number.isInteger(index) || index < 0 || index >= recipe.layers.length) {
      const last = recipe.layers.length - 1;
      throw new McpCallerError(`triangle retile_gif: layer ${index} is outside this recipe (0..${last})`);
    }
  }
  if (!engineVersionAtLeast(engineVersion, '2.16.0')) return { recipe, injectLayers: originalOrder };
  // The engine stacks paints, so a none paint alone never masks a pixel.
  const layers = recipe.layers.map((layer) => {
    const { fills, layout } = layer.designs;
    if (
      fills?.length !== 2 ||
      fills[0]?.basis !== 'pixel' ||
      fills[1]?.basis !== 'none' ||
      fills.some((paint) => paint.hidden) ||
      layout.style === 'random' ||
      layout.style === 'flow' ||
      layout.skipRatio !== undefined
    )
      return layer;
    return { ...layer, designs: { ...layer.designs, layout: { ...layout, skipRatio: 0.5 } } };
  });
  return { recipe: { ...recipe, layers }, injectLayers: originalOrder };
}

function scaleRecipeCanvas(recipe: Recipe, width: number): Recipe {
  if (!Number.isInteger(width) || width < 64 || width > 4096) {
    throw new McpCallerError('triangle retile_gif: width must be an integer from 64 to 4096');
  }
  const sourceWidth = recipe.canvas.width;
  const sourceHeight = recipe.canvas.height;
  if (sourceWidth === width) return recipe;
  const height = Math.max(1, Math.round((sourceHeight * width) / sourceWidth));
  return {
    ...recipe,
    canvas: {
      ...recipe.canvas,
      width,
      height
    }
  };
}

async function loadGifBytes(
  input: { url?: string; uploadId?: string },
  artifacts: McpArtifactStore | undefined,
  signal?: AbortSignal
): Promise<{ bytes: Buffer; label: string }> {
  if ((input.url === undefined) === (input.uploadId === undefined)) {
    throw new McpCallerError('triangle retile_gif: pass exactly one of "url" or "uploadId"');
  }
  if (input.uploadId !== undefined) {
    if (!artifacts) {
      throw new McpCallerError(
        'triangle retile_gif: uploadId requires the hosted artifact store (POST /api/mcp/uploads)'
      );
    }
    const uploaded = artifacts.consumeUpload(input.uploadId);
    if (!uploaded) {
      throw new McpCallerError(`triangle retile_gif: unknown uploadId "${input.uploadId}"`);
    }
    assertGifMagic(uploaded.bytes, 'upload');
    return { bytes: uploaded.bytes, label: 'upload' };
  }

  const url = input.url!;
  if (/^http:\/\//i.test(url)) {
    throw new McpCallerError('triangle retile_gif: GIF URLs must use https');
  }
  let bytes: Buffer;
  try {
    bytes = await safeHttpsFetch(url, {
      maxBytes: MCP_UPLOAD_MAX_BYTES,
      label: 'GIF',
      signal,
      accept: GIF_ACCEPT,
      userAgent: RETILE_GIF_USER_AGENT,
      assertContentType: isGifContentType
    });
  } catch (error) {
    if (error instanceof SafeFetchError) {
      throw new McpCallerError(error.message.replace(/^triangle sequence:/, 'triangle retile_gif:'));
    }
    throw error;
  }
  assertGifMagic(bytes, 'GIF');
  return { bytes, label: 'GIF' };
}

const retileInput = z.strictObject({
  visibility: z.enum(['private', 'public']).default('private'),
  url: z
    .string()
    .url()
    .optional()
    .describe('https URL of a GIF fetched server-side (SSRF-safe; size and timeout limited)'),
  uploadId: z.string().min(1).optional().describe('Id returned by POST /api/mcp/uploads for a GIF body'),
  recipe: generationRecipeInput.optional(),
  name: storedName.optional(),
  seed: z.string().min(1).describe('Seed locked across every frame'),
  engineVersion: z
    .string()
    .min(1)
    .describe('Exact retained engine SemVer. Required; no fallback to the latest engine'),
  layer: z
    .number()
    .int()
    .min(0)
    .optional()
    .describe('Single layer whose designs.image receives each frame (default 0). Prefer "layers" for stacks'),
  layers: z
    .array(z.number().int().min(0))
    .min(1)
    .max(8)
    .optional()
    .describe(
      'Layer indexes that each receive the current frame and stack. Indexes refer to the original recipe'
    ),
  fps: z
    .number()
    .min(1)
    .max(RETILE_GIF_FPS_MAX)
    .optional()
    .describe(
      `When set, resample every frame to 1/fps seconds instead of preserving source delays (1–${RETILE_GIF_FPS_MAX})`
    ),
  maxFrames: z
    .number()
    .int()
    .min(1)
    .max(HOSTED_SEQUENCE_FRAME_CAP)
    .optional()
    .describe(`Keep at most this many source frames (1–${HOSTED_SEQUENCE_FRAME_CAP})`),
  width: z
    .number()
    .int()
    .min(64)
    .max(4096)
    .optional()
    .describe('Optional output canvas width in pixels; height scales to preserve aspect'),
  loop: z
    .union([z.boolean(), z.number().int().min(0)])
    .default(true)
    .describe('GIF loop: true/0 = forever (default), false = play once, or an explicit repeat count'),
  removeBackground: z
    .boolean()
    .optional()
    .describe(
      'When true, cut the subject out of each GIF frame with on-server U²-NetP before tiling (alpha mask; no paid API)'
    ),
  animate: z
    .array(
      z.object({
        path: z
          .string()
          .min(1)
          .describe('Dot-separated recipe path in the original recipe, e.g. layers.0.opacity'),
        values: z.array(z.unknown()).min(1).max(48).optional(),
        mode: z.enum(['loop', 'pingpong', 'random']).optional(),
        every: z.number().int().min(1).max(48).optional(),
        from: z.number().finite().optional(),
        to: z.number().finite().optional(),
        easing: z.enum(['linear', 'ease-in', 'ease-out', 'ease-in-out', 'smootherstep']).optional()
      })
    )
    .max(16)
    .optional()
    .describe(
      'Optional per-frame recipe steps. Use {path, values, mode, every} or {path, from, to, easing}. Paths must be valid recipe fields.'
    )
});

async function sendRetileProgress(
  callCtx: {
    mcpReq: {
      _meta?: { progressToken?: string | number };
      notify: (notification: { method: string; params?: Record<string, unknown> }) => Promise<void>;
    };
  },
  completed: number,
  total: number,
  message: string
): Promise<void> {
  const progressToken = callCtx.mcpReq._meta?.progressToken;
  if (typeof progressToken !== 'string' && typeof progressToken !== 'number') return;
  try {
    await callCtx.mcpReq.notify({
      method: 'notifications/progress',
      params: {
        progressToken,
        progress: completed,
        total,
        message
      }
    });
  } catch {
    // Transport may not support mid-call notifications; rendering continues.
  }
}

export const registerRetileGif: RegisterTools = (server, ctx) => {
  const { db, publicBaseUrl, resolveRecipe, artifacts, artifactSignSecret } = ctx;

  server.registerTool(
    'retile_gif',
    {
      title: 'Retile a GIF through a recipe',
      description: [
        'Decode an animated GIF, render every frame through one recipe + seed (source-image path), and re-encode a GIF.',
        'Image bytes never return inline: the tool stores the GIF and the first frame roll, then returns ids and URLs. visibility defaults to private; private gifUrl is a short-lived signed link (and the signed-in owner can open the unsigned path). Set visibility to public to publish a revocable share.',
        `Pass exactly one of "url" (https, SSRF-safe fetch) or "uploadId" from POST /api/mcp/uploads (same Bearer auth / generate scope as this tool). Inline base64 is refused because it hits the hosted ${MCP_HTTP_MAX_REQUEST_BODY_BYTES}-byte (4 MiB) MCP body cap.`,
        `Timing: source frame delays are preserved by default (clamped to >= 2 centiseconds). Pass "fps" (1–${RETILE_GIF_FPS_MAX}) to resample uniformly. Optional "maxFrames" truncates the source (hosted cap ${HOSTED_SEQUENCE_FRAME_CAP}).`,
        `Limits: decoded source frames follow the hosted sequence caps (${HOSTED_SEQUENCE_FRAME_CAP} frames, ${HOSTED_SEQUENCE_TOTAL_MAX_BYTES} bytes total); rendered GIF output must stay under ${HOSTED_SEQUENCE_OUTPUT_MAX_BYTES} bytes; estimated work must stay under ${RETILE_GIF_MAX_TRIANGLE_FRAMES} triangle-frames (triangles × frames, ×2 with removeBackground). Over-limit calls fail with isError and guidance to use fewer frames or columns.`,
        'Inline recipes may omit designs.image on injected layers: the tool fills a placeholder before validation, then injects each GIF frame. https fetches send a descriptive User-Agent so CDNs that reject empty agents still serve the GIF.',
        'Pass "layers" (e.g. [0,1,2]) to inject the current frame into several layers without changing any layer layout or dropping unselected layers.',
        'Optional "animate" steps recipe paths across frames: {path, values, mode: loop|pingpong|random, every} or {path, from, to, easing}. Nested numeric paths (e.g. layers.N.designs.layout.columns) merge into the existing object. random is seeded from the tool seed.',
        'Optional "removeBackground" runs free on-server U²-NetP (Apache-2.0) per frame before tiling, writing an alpha mask so background tiles follow existing alpha placement/fill rules. Expect roughly +1–2s per frame on the shared CPU VM after the first-use model load (~4.6 MiB).',
        'Sends MCP progress notifications per frame when the client provides a progressToken, so long jobs do not idle-timeout.',
        'Requires an exact engineVersion pin (same as sequence). Animated WebP/MP4 output is out of scope for this tool.'
      ].join(' '),
      // Preserve extra keys through SDK parsing so the handler can report a caller error.
      inputSchema: retileInput.loose().meta({ additionalProperties: false }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: true
      },
      outputSchema: z.object({
        rollId: z.string(),
        gifId: z.string(),
        frameCount: z.number(),
        sourceFrameCount: z.number(),
        truncated: z.boolean(),
        fps: z.number().nullable(),
        pngUrl: z.url(),
        gifUrl: z.url(),
        visibility: z.enum(['private', 'public']),
        rollUrl: z.url(),
        gifUrlExpiresAt: z.string().optional(),
        gifUrlTtlSeconds: z.number().int().positive().optional(),
        shareUrls: z
          .object({
            png: z.url(),
            gif: z.url()
          })
          .optional()
      })
    },
    withRecipeErrors(async (args, callCtx) => {
      try {
        const unknownKeys = Object.keys(args).filter((key) => !Object.hasOwn(retileInput.shape, key));
        if (unknownKeys.length)
          throw new McpCallerError(`triangle retile_gif: unknown arguments: ${unknownKeys.join(', ')}`);
        const signal = callCtx.mcpReq.signal;
        throwIfAborted(signal);
        runCallerAssert(() => assertReleasedEngine(args.engineVersion));
        const fps = args.fps;
        if (fps !== undefined) {
          runCallerAssert(() => assertSequenceFps(fps, { min: 1, max: RETILE_GIF_FPS_MAX }));
        }
        if ((args.recipe === undefined) === (args.name === undefined)) {
          throw new McpCallerError('pass exactly one of "recipe" (inline JSON) or "name" (a stored recipe)');
        }
        if (!artifacts) {
          throw new McpCallerError('triangle retile_gif: artifact store is not configured on this server');
        }

        const loaded = await loadGifBytes({ url: args.url, uploadId: args.uploadId }, artifacts, signal);
        throwIfAborted(signal);

        const pageLimit = args.maxFrames ?? HOSTED_SEQUENCE_FRAME_CAP;
        const decoded = await decodeGifFrames(loaded.bytes, {
          maxFrames: pageLimit,
          label: loaded.label
        });
        throwIfAborted(signal);

        let remaining = HOSTED_SEQUENCE_TOTAL_MAX_BYTES;
        for (const frame of decoded.frames) {
          if (frame.png.byteLength > remaining) {
            throw new McpCallerError(
              `triangle retile_gif: frames exceed ${HOSTED_SEQUENCE_TOTAL_MAX_BYTES} byte total limit`
            );
          }
          remaining -= frame.png.byteLength;
        }
        if (decoded.frames.length > HOSTED_SEQUENCE_FRAME_CAP) {
          throw new McpCallerError(
            `triangle retile_gif: at most ${HOSTED_SEQUENCE_FRAME_CAP} frames per hosted call`
          );
        }

        let framePngs = decoded.frames.map((frame) => frame.png);
        if (args.removeBackground === true) {
          const cutouts: Buffer[] = [];
          for (let index = 0; index < framePngs.length; index++) {
            throwIfAborted(signal);
            try {
              cutouts.push(await removeBackgroundFromPng(framePngs[index]!));
            } catch (error) {
              if (error instanceof McpCallerError) throw error;
              throw new McpCallerError(
                `triangle retile_gif: removeBackground failed on ${loaded.label} frame ${index}: ${(error as Error).message}`
              );
            }
          }
          framePngs = cutouts;
          remaining = HOSTED_SEQUENCE_TOTAL_MAX_BYTES;
          for (const png of framePngs) {
            if (png.byteLength > remaining) {
              throw new McpCallerError(
                `triangle retile_gif: frames exceed ${HOSTED_SEQUENCE_TOTAL_MAX_BYTES} byte total limit after removeBackground`
              );
            }
            remaining -= png.byteLength;
          }
        }

        const listed = resolveRetileTargetLayers({ layer: args.layer, layers: args.layers });
        const recipeInput =
          args.recipe !== undefined ? ensureRetileLayerImages(args.recipe, listed) : undefined;
        const resolved = resolveRecipe({
          recipe: recipeInput,
          name: args.name,
          save: true
        });
        let working = parseRecipe(ensureRetileLayerImages(resolved.recipe, listed));
        if (args.width !== undefined) working = scaleRecipeCanvas(working, args.width);
        const prepared = prepareRetileRecipe(working, listed, args.engineVersion);
        const recipe = prepared.recipe;
        runCallerAssert(() => assertSequenceLayers(recipe, prepared.injectLayers));
        const animate = args.animate as RetileAnimateEntry[] | undefined;
        const mapRecipe = createRetileAnimateMapper(recipe, animate, args.seed);
        assertRetileCostBudget({
          recipe,
          frameCount: framePngs.length,
          removeBackground: args.removeBackground === true,
          animate
        });

        const firstDelay = decoded.frames[0]?.delayMs ?? 1000 / DEFAULT_SEQUENCE_FPS;
        const inferredFps = 1000 / Math.max(clampGifDelayMs(firstDelay), 1);
        const renderFps = args.fps ?? Math.min(Math.max(inferredFps, 1), RETILE_GIF_FPS_MAX);

        const rendered = runSequenceFromFrames({
          frames: framePngs.map((png, index) => ({
            bytes: png,
            label: `${loaded.label} frame ${index}`
          })),
          recipe,
          seed: args.seed,
          engineVersion: args.engineVersion,
          layer: prepared.injectLayers[0] ?? 0,
          layers: prepared.injectLayers,
          fps: renderFps,
          input: 'inline',
          sourceFrameCount: decoded.sourceFrameCount,
          truncated: decoded.truncated,
          signal,
          ...(mapRecipe !== undefined ? { mapRecipe } : {}),
          onProgress: (completed, total) => {
            void sendRetileProgress(
              callCtx as Parameters<typeof sendRetileProgress>[0],
              completed,
              total,
              `retile_gif frame ${completed}/${total}`
            );
          }
        });
        throwIfAborted(signal);

        const delaysMs = resolveGifEncodeDelaysMs({
          frameCount: rendered.framePngs.length,
          sourceDelaysMs: decoded.frames.map((frame) => frame.delayMs),
          fps: args.fps
        });
        const loopCount = typeof args.loop === 'boolean' ? (args.loop ? 0 : 1) : args.loop;
        const gif = encodeGifBytes({
          frames: rendered.framePngs,
          delaysMs,
          loop: loopCount
        });
        runCallerAssert(() => assertSequenceOutputBudget(gif.length, HOSTED_SEQUENCE_OUTPUT_MAX_BYTES));

        const firstPng = rendered.framePngs[0];
        const firstScene = rendered.scenes[0];
        if (!firstPng || !firstScene || !resolved.stored) {
          throw new McpCallerError('triangle retile_gif: render produced no frames');
        }

        const roll = db().addRoll({
          revisionId: resolved.stored.revisionId,
          seed: args.seed,
          engineVersion: firstScene.engineVersion,
          itemCount: firstScene.items.length,
          png: firstPng,
          pngWidth: recipe.canvas.width,
          scene: firstScene
        });

        const artifact = artifacts.putGif(gif, {
          frameCount: rendered.framePngs.length,
          rollId: roll.id
        });

        const share = args.visibility === 'public' ? db().shares.publish(roll.id, false) : null;
        const rollUrl = publicBaseUrl + (share ? `/s/${share.slug}` : `/rolls/${roll.id}`);
        const pngUrl = share ? `${rollUrl}/image.png` : rollAssetUrl(publicBaseUrl, roll.id, 'png');
        const unsignedGifUrl = `${publicBaseUrl}/api/mcp/artifacts/${encodeURIComponent(artifact.id)}.gif`;
        let gifUrl = unsignedGifUrl;
        let gifUrlExpiresAt: string | undefined;
        if (args.visibility === 'private') {
          if (!artifactSignSecret) {
            throw new McpCallerError(
              'triangle retile_gif: private GIF URLs require SESSION_SECRET (or MCP_BEARER_TOKEN) so the server can mint a short-lived signed link'
            );
          }
          const signed = signedArtifactGifUrl(publicBaseUrl, artifactSignSecret, artifact.id);
          gifUrl = signed.url;
          gifUrlExpiresAt = new Date(signed.exp * 1000).toISOString();
        }
        return result({
          rollId: roll.id,
          gifId: artifact.id,
          frameCount: rendered.framePngs.length,
          sourceFrameCount: decoded.sourceFrameCount,
          truncated: decoded.truncated,
          fps: args.fps ?? null,
          pngUrl,
          gifUrl,
          visibility: args.visibility,
          rollUrl,
          ...(gifUrlExpiresAt !== undefined
            ? { gifUrlExpiresAt, gifUrlTtlSeconds: MCP_ARTIFACT_SIGNED_TTL_SECONDS }
            : {}),
          ...(share ? { shareUrls: { png: pngUrl, gif: unsignedGifUrl } } : {})
        });
      } catch (error) {
        if (error instanceof GifDecodeError) throw new McpCallerError(error.message);
        throw error;
      }
    })
  );
};
