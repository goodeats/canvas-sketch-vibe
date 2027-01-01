import { assertReleasedEngine, type Recipe } from '@canvas-sketch-vibe/triangle-core';
import {
  assertSequenceFps,
  assertSequenceOutputBudget,
  assertSequenceRecipe,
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
  MCP_UPLOAD_MAX_BYTES,
  type McpArtifactStore
} from '../../../../server/services/mcp-artifact-store.js';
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
 * Inject a tiny placeholder `designs.image` on the target layer when missing so
 * fill/stroke `pixel`, placement, and tone recipes validate before frame injection.
 * Real GIF frames overwrite this in `runSequenceFromFrames`.
 */
export function ensureRetileLayerImage(recipe: unknown, layer: number): unknown {
  if (recipe === null || typeof recipe !== 'object' || Array.isArray(recipe)) return recipe;
  const layers = (recipe as { layers?: unknown }).layers;
  if (!Array.isArray(layers) || !Number.isInteger(layer) || layer < 0 || layer >= layers.length) {
    return recipe;
  }
  const target = layers[layer];
  if (target === null || typeof target !== 'object' || Array.isArray(target)) return recipe;
  const designs = (target as { designs?: unknown }).designs;
  if (designs === null || typeof designs !== 'object' || Array.isArray(designs)) return recipe;
  if (layerHasUsableImage(designs as Record<string, unknown>)) return recipe;

  return {
    ...(recipe as Record<string, unknown>),
    layers: layers.map((candidate, index) => {
      if (index !== layer) return candidate;
      const layerObj = candidate as Record<string, unknown>;
      const designsObj = designs as Record<string, unknown>;
      return {
        ...layerObj,
        designs: {
          ...designsObj,
          image: {
            source: { type: 'data-uri', uri: RETILE_PLACEHOLDER_PNG_URI },
            fit: 'cover'
          }
        }
      };
    })
  };
}

function scaleRecipeCanvas(recipe: Recipe, width: number): Recipe {
  if (!Number.isInteger(width) || width < 64 || width > 4096) {
    throw new Error('triangle retile_gif: width must be an integer from 64 to 4096');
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
    throw new Error('triangle retile_gif: pass exactly one of "url" or "uploadId"');
  }
  if (input.uploadId !== undefined) {
    if (!artifacts) {
      throw new Error(
        'triangle retile_gif: uploadId requires the hosted artifact store (POST /api/mcp/uploads)'
      );
    }
    const uploaded = artifacts.consumeUpload(input.uploadId);
    if (!uploaded) {
      throw new Error(`triangle retile_gif: unknown uploadId "${input.uploadId}"`);
    }
    assertGifMagic(uploaded.bytes, 'upload');
    return { bytes: uploaded.bytes, label: 'upload' };
  }

  const url = input.url!;
  if (/^http:\/\//i.test(url)) {
    throw new Error('triangle retile_gif: GIF URLs must use https');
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
      throw new Error(error.message.replace(/^triangle sequence:/, 'triangle retile_gif:'));
    }
    throw error;
  }
  assertGifMagic(bytes, 'GIF');
  return { bytes, label: 'GIF' };
}

export const registerRetileGif: RegisterTools = (server, ctx) => {
  const { db, publicBaseUrl, resolveRecipe, artifacts } = ctx;

  server.registerTool(
    'retile_gif',
    {
      title: 'Retile a GIF through a recipe',
      description: [
        'Decode an animated GIF, render every frame through one recipe + seed (source-image path), and re-encode a GIF.',
        'Image bytes never return inline: the tool stores the GIF and the first frame roll, then returns ids and shareable URLs only.',
        `Pass exactly one of "url" (https, SSRF-safe fetch) or "uploadId" from POST /api/mcp/uploads (same Bearer auth / generate scope as this tool). Inline base64 is refused because it hits the hosted ${MCP_HTTP_MAX_REQUEST_BODY_BYTES}-byte (4 MiB) MCP body cap.`,
        `Timing: source frame delays are preserved by default (clamped to >= 2 centiseconds). Pass "fps" (1–${RETILE_GIF_FPS_MAX}) to resample uniformly. Optional "maxFrames" truncates the source (hosted cap ${HOSTED_SEQUENCE_FRAME_CAP}).`,
        `Limits: decoded source frames follow the hosted sequence caps (${HOSTED_SEQUENCE_FRAME_CAP} frames, ${HOSTED_SEQUENCE_TOTAL_MAX_BYTES} bytes total); rendered GIF output must stay under ${HOSTED_SEQUENCE_OUTPUT_MAX_BYTES} bytes; embedded source images stay within the 1024px-per-side PNG limit. Over-limit calls fail with isError.`,
        'Inline recipes may omit designs.image on the target layer: the tool fills a placeholder before validation, then injects each GIF frame. https fetches send a descriptive User-Agent so CDNs that reject empty agents still serve the GIF.',
        'Requires an exact engineVersion pin (same as sequence). Animated WebP/MP4 output is out of scope for this tool.'
      ].join(' '),
      inputSchema: z.object({
        url: z
          .string()
          .url()
          .optional()
          .describe('https URL of a GIF fetched server-side (SSRF-safe; size and timeout limited)'),
        uploadId: z
          .string()
          .min(1)
          .optional()
          .describe('Id returned by POST /api/mcp/uploads for a GIF body'),
        recipe: generationRecipeInput.optional(),
        name: storedName.optional(),
        seed: z.string().min(1).describe('Seed locked across every frame'),
        engineVersion: z
          .string()
          .min(1)
          .describe('Exact retained engine SemVer. Required; no fallback to the latest engine'),
        layer: z.number().int().min(0).default(0).describe('Layer whose designs.image receives each frame'),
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
          .describe('GIF loop: true/0 = forever (default), false = play once, or an explicit repeat count')
      }),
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
        shareUrls: z.object({
          png: z.url(),
          gif: z.url()
        })
      })
    },
    withRecipeErrors(async (args, callCtx) => {
      try {
        const signal = callCtx.mcpReq.signal;
        throwIfAborted(signal);
        assertReleasedEngine(args.engineVersion);
        if (args.fps !== undefined) {
          assertSequenceFps(args.fps, { min: 1, max: RETILE_GIF_FPS_MAX });
        }
        if ((args.recipe === undefined) === (args.name === undefined)) {
          throw new Error('pass exactly one of "recipe" (inline JSON) or "name" (a stored recipe)');
        }
        if (!artifacts) {
          throw new Error('triangle retile_gif: artifact store is not configured on this server');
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
            throw new Error(
              `triangle retile_gif: frames exceed ${HOSTED_SEQUENCE_TOTAL_MAX_BYTES} byte total limit`
            );
          }
          remaining -= frame.png.byteLength;
        }
        if (decoded.frames.length > HOSTED_SEQUENCE_FRAME_CAP) {
          throw new Error(`triangle retile_gif: at most ${HOSTED_SEQUENCE_FRAME_CAP} frames per hosted call`);
        }

        const recipeInput =
          args.recipe !== undefined ? ensureRetileLayerImage(args.recipe, args.layer) : undefined;
        const resolved = resolveRecipe({
          recipe: recipeInput,
          name: args.name,
          save: true
        });
        const recipe =
          args.width !== undefined ? scaleRecipeCanvas(resolved.recipe, args.width) : resolved.recipe;
        assertSequenceRecipe(recipe, args.layer);

        const firstDelay = decoded.frames[0]?.delayMs ?? 1000 / DEFAULT_SEQUENCE_FPS;
        const inferredFps = 1000 / Math.max(clampGifDelayMs(firstDelay), 1);
        const renderFps = args.fps ?? Math.min(Math.max(inferredFps, 1), RETILE_GIF_FPS_MAX);

        const rendered = runSequenceFromFrames({
          frames: decoded.frames.map((frame, index) => ({
            bytes: frame.png,
            label: `${loaded.label} frame ${index}`
          })),
          recipe,
          seed: args.seed,
          engineVersion: args.engineVersion,
          layer: args.layer,
          fps: renderFps,
          input: 'inline',
          sourceFrameCount: decoded.sourceFrameCount,
          truncated: decoded.truncated,
          signal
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
        assertSequenceOutputBudget(gif.length, HOSTED_SEQUENCE_OUTPUT_MAX_BYTES);

        const firstPng = rendered.framePngs[0];
        const firstScene = rendered.scenes[0];
        if (!firstPng || !firstScene || !resolved.stored) {
          throw new Error('triangle retile_gif: render produced no frames');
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

        const pngUrl = rollAssetUrl(publicBaseUrl, roll.id, 'png');
        const gifUrl = `${publicBaseUrl}/api/mcp/artifacts/${encodeURIComponent(artifact.id)}.gif`;
        return result({
          rollId: roll.id,
          gifId: artifact.id,
          frameCount: rendered.framePngs.length,
          sourceFrameCount: decoded.sourceFrameCount,
          truncated: decoded.truncated,
          fps: args.fps ?? null,
          pngUrl,
          gifUrl,
          shareUrls: { png: pngUrl, gif: gifUrl }
        });
      } catch (error) {
        if (error instanceof GifDecodeError) throw new Error(error.message);
        throw error;
      }
    })
  );
};
