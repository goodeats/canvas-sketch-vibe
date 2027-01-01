import { assertReleasedEngine, parseRecipe } from '@canvas-sketch-vibe/triangle-core';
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
import { z } from 'zod';
import { McpCallerError, runCallerAssert } from '../mcp-caller-error.js';
import { resolveSequenceFrames, SequenceFrameError } from '../resolve-sequence-frames.js';
import {
  generationRecipeInput,
  image,
  MCP_HTTP_MAX_REQUEST_BODY_BYTES,
  type RegisterTools,
  result,
  storedName,
  throwIfAborted,
  withRecipeErrors
} from '../server-helpers.js';

export const registerSequence: RegisterTools = (server, ctx) => {
  const { db, resolveBase } = ctx;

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
    withRecipeErrors(async (args, ctx) => {
      try {
        const signal = ctx.mcpReq.signal;
        throwIfAborted(signal);
        runCallerAssert(() => assertReleasedEngine(args.engineVersion));
        runCallerAssert(() => assertSequenceFps(args.fps, { min: 1, max: 30 }));
        if ((args.recipe === undefined) === (args.name === undefined)) {
          throw new McpCallerError('pass exactly one of "recipe" (inline JSON) or "name" (a stored recipe)');
        }
        if ((args.chainBase === undefined) !== (args.lock === undefined)) {
          throw new McpCallerError('pass both chainBase and lock together, or neither');
        }
        const recipe =
          args.name !== undefined
            ? db().getRevision(args.name).recipe
            : parseRecipe(resolveBase(args.recipe));
        const sources = await resolveSequenceFrames(args.frames, { signal });
        throwIfAborted(signal);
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
          maxOutputBytes: args.encode === 'none' ? HOSTED_SEQUENCE_OUTPUT_MAX_BYTES : undefined,
          signal
        });
        throwIfAborted(signal);
        const structured = { manifest: rendered.manifest, encode: args.encode };
        if (args.encode === 'gif') {
          const gif = encodeGifBytes({ frames: rendered.framePngs, fps: args.fps });
          runCallerAssert(() => assertSequenceOutputBudget(gif.length));
          return result(structured, [image(gif, 'image/gif')]);
        }
        return result(
          structured,
          rendered.framePngs.map((png) => image(png))
        );
      } catch (error) {
        if (error instanceof SequenceFrameError) throw error;
        throw error;
      }
    })
  );
};
