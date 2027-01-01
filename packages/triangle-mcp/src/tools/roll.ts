import {
  assertReleasedEngine,
  ENGINE_VERSION,
  generate,
  MCP_RERENDER_RECOVERY_HINT,
  newSeed,
  PRINT_DPI_MAX,
  PRINT_DPI_MIN,
  PRINT_PRESET_IDS,
  renderSvg
} from '@canvas-sketch-vibe/triangle-core';
import { exportRoll, renderPng } from '@canvas-sketch-vibe/triangle-core/png';
import type { ResourceLink } from '@modelcontextprotocol/server';
import { z } from 'zod';
import { McpCallerError } from '../mcp-caller-error.js';
import {
  generationRecipeInput,
  type ImageBlock,
  image,
  listCursor,
  MCP_LIST_DEFAULT_LIMIT,
  MCP_LIST_MAX_LIMIT,
  MCP_ROLL_PREVIEW_WIDTH_BUDGET,
  previewWidth,
  type RegisterTools,
  result,
  rollAssetUrl,
  rollRow,
  storedName,
  throwIfAborted,
  withRecipeErrors
} from '../server-helpers.js';

/**
 * Multi-count roll loop with a cancellation check before every iteration.
 * Exported so unit tests can prove a mid-loop abort stops further work.
 */
export function forEachRollIndex(
  count: number,
  signal: AbortSignal | undefined,
  iterate: (index: number) => void
): void {
  for (let index = 0; index < count; index += 1) {
    throwIfAborted(signal);
    iterate(index);
  }
}

export const registerRoll: RegisterTools = (server, ctx) => {
  const { db, defaultPreviewWidth, publicBaseUrl, resolveRecipe, rollLink } = ctx;

  server.registerTool(
    'roll',
    {
      title: 'Roll a recipe',
      description: [
        'Generate and render rolls of a recipe and return each as a PNG you can look at.',
        'Pass an inline "recipe" or the "name" of a stored one. Each roll gets a fresh random seed unless "seed" is given (same recipe + seed + pinned engineVersion = same image). Stored recipes generate with that revision\'s pinned engine; inline recipes use this engine.',
        "Lock traits from a stored roll with recipe.base: { rollId, lock, ids? } instead of an inline base.scene (exactly one). The hosted boundary loads that roll's saved scene before generate; rolls saved before engine 2.2.0 have none, and pinned engines before 2.2.0 reject base.",
        'Each roll is saved so it shows up in the hosted /rolls feed. An inline recipe with no "name" is stored as untitled-<hash> of its parsed JSON (same recipe, same name). Pass save=false for a throwaway preview that is not stored. "width" only sizes the preview; stored PNGs stay at full canvas size. Pass parentRollId to store the roll as a child in that roll\'s thread. parentRollId is only kept when save is true.',
        'In the default image response, a stored roll includes resource_link blocks for its PNG and SVG (the same /api/rolls/:id.png and .svg paths as the app); read them with resources/read. A save=false preview has no stored asset, so it has no link.',
        'Pass responseFormat: "url" to return only { rollId, url } per roll. The URL points to the stored full-size PNG. URL responses require save=true and skip rendering and sending inline previews.',
        `Image response budget: count × width must be ≤ ${MCP_ROLL_PREVIEW_WIDTH_BUDGET} px (for example 8×512 or 4×1024). Larger previews fail with isError; split the request, lower width, or use responseFormat: "url" and fetch images with resources/read.`,
        'How-it-works docs are MCP resources at triangle://docs/<slug>: read triangle://docs/recipes for fields and triangle://docs/first-image for the worked make-art loop.'
      ].join(' '),
      inputSchema: z.object({
        recipe: generationRecipeInput.optional(),
        name: storedName.optional(),
        seed: z.string().min(1).optional().describe('Reproduce one specific roll'),
        count: z.number().int().min(1).max(8).default(1).describe('Number of rolls with fresh seeds'),
        width: previewWidth.default(defaultPreviewWidth),
        responseFormat: z
          .enum(['image', 'url'])
          .default('image')
          .describe('Return inline PNG previews, or only a stored roll id and PNG URL per roll.'),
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
          z.union([
            z.object({
              seed: z.string(),
              items: z.number(),
              engineVersion: z.string(),
              parentRollId: z.string().nullable(),
              rollId: z.string().optional(),
              recipe: z.string().optional(),
              revision: z.number().optional()
            }),
            z.object({ rollId: z.string(), url: z.url() })
          ])
        )
      })
    },
    withRecipeErrors((args, ctx) => {
      const signal = ctx.mcpReq.signal;
      throwIfAborted(signal);
      const urlOnly = args.responseFormat === 'url';
      if (urlOnly && !args.save) {
        throw new McpCallerError(
          'responseFormat "url" requires save=true so each roll has a stored PNG URL.'
        );
      }
      const previewPixels = args.count * args.width;
      if (!urlOnly && previewPixels > MCP_ROLL_PREVIEW_WIDTH_BUDGET) {
        throw new McpCallerError(
          `roll response budget exceeded: count × width is ${args.count} × ${args.width} = ${previewPixels} px, over the ${MCP_ROLL_PREVIEW_WIDTH_BUDGET} px budget. Lower count or width and call again, split the rolls across calls, or save them and fetch each with get_roll_image.`
        );
      }
      if (args.seed !== undefined && args.count > 1)
        throw new McpCallerError('"seed" reproduces one roll; drop "count" or "seed"');
      if (args.parentRollId !== undefined && !args.save) {
        throw new McpCallerError(
          'parentRollId only applies to a stored roll. Drop parentRollId, or leave save at its default (true) so the child is kept.'
        );
      }
      const { recipe, stored: revision, engineVersion } = resolveRecipe(args);
      const stored = args.save ? revision : undefined;

      const rolls: Array<
        | { rollId: string; url: string }
        | {
            seed: string;
            items: number;
            engineVersion: string;
            parentRollId: string | null;
            rollId?: string;
            recipe?: string;
            revision?: number;
          }
      > = [];
      const images: ImageBlock[] = [];
      const links: ResourceLink[] = [];
      forEachRollIndex(args.count, signal, () => {
        const seed = args.seed ?? newSeed();
        const scene = generate(recipe, seed, engineVersion);
        const png = urlOnly
          ? undefined
          : (exportRoll({
              scene,
              canvasWidth: recipe.canvas.width,
              canvasHeight: recipe.canvas.height,
              width: args.width,
              format: 'png'
            })[0]!.data as Buffer);
        if (png) images.push(image(png));
        const savedRoll = stored
          ? db().addRoll({
              revisionId: stored.revisionId,
              seed,
              engineVersion: scene.engineVersion,
              itemCount: scene.items.length,
              png:
                png && args.width === recipe.canvas.width
                  ? png
                  : (exportRoll({
                      scene,
                      canvasWidth: recipe.canvas.width,
                      canvasHeight: recipe.canvas.height,
                      format: 'png'
                    })[0]!.data as Buffer),
              pngWidth: recipe.canvas.width,
              scene,
              parentRollId: args.parentRollId
            })
          : undefined;
        if (savedRoll && urlOnly) {
          rolls.push({ rollId: savedRoll.id, url: rollAssetUrl(publicBaseUrl, savedRoll.id, 'png') });
          return;
        }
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
      });
      return result({ rolls }, images, links);
    })
  );
};

export const registerListRolls: RegisterTools = (server, ctx) => {
  const { db } = ctx;
  const outputSchema = z.object({
    rolls: z.array(rollRow).or(
      z.array(
        z.object({
          id: z.string(),
          paramDiff: z.array(z.object({ path: z.string(), base: z.unknown(), value: z.unknown() })).nullable()
        })
      )
    ),
    nextCursor: z.string().nullable()
  });
  server.registerTool(
    'list_rolls',
    {
      title: 'List stored rolls',
      description: [
        'Stored rolls, newest first, including children. parentRollId is null when the roll starts a thread. Filter by recipe and/or starred. Alternatively pass batchId alone for ids and parameter diffs across all review states (max 50 per page).',
        `Paged: pass "limit" (1–${MCP_LIST_MAX_LIMIT}) and the previous response's opaque "nextCursor" as "cursor" until nextCursor is null. Cursors work the same over stdio and hosted HTTP; an invalid or tampered cursor returns isError.`
      ].join(' '),
      inputSchema: z.object({
        name: storedName.optional(),
        starred: z.boolean().optional(),
        batchId: z.string().min(1).optional(),
        cursor: listCursor.optional(),
        limit: z.number().int().min(1).max(MCP_LIST_MAX_LIMIT).default(MCP_LIST_DEFAULT_LIMIT)
      }),
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
      outputSchema
    },
    ({ name, starred, batchId, cursor, limit }) => {
      if (batchId) {
        if (name || starred !== undefined) throw new McpCallerError('Use batchId without name or starred');
        const page = db().listBatchRolls(batchId, { cursor, limit: Math.min(limit, 50) });
        return result({
          rolls: page.rolls.map(({ id, paramDiff }) => ({ id, paramDiff })),
          nextCursor: page.nextCursor
        });
      }
      return result(outputSchema.parse(db().listRollPage({ recipe: name, starred, cursor, limit })));
    }
  );
};

export const registerStarRoll: RegisterTools = (server, ctx) => {
  const { db } = ctx;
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
    ({ rollId, starred }) => result(rollRow.parse(db().setStarred(rollId, starred)))
  );
};

export const registerGetRollImage: RegisterTools = (server, ctx) => {
  const { db, rollLink } = ctx;
  server.registerTool(
    'get_roll_image',
    {
      title: 'Show a stored roll',
      description: [
        'Return the PNG stored with a roll plus resource_link blocks for its HTTPS PNG and SVG at /api/rolls/:id.png and .svg (read either with resources/read).',
        'Pass "width" to re-render at another pixel size from its recipe revision and seed using the roll\'s exact pinned engine.',
        `Pass "size" for an export-only physical print: a preset (${PRINT_PRESET_IDS.join(', ')}) or custom WxH such as 8.5x11 or 210x297mm, with optional units, orientation, dpi (default 300), bleed, and cropMarks. It fits the same frozen composition onto the trim; the stored recipe, scene, and PNG are unchanged. "size" and "width" are mutually exclusive.`,
        'A missing engine fails with isError (omit width and size to retrieve stored PNG). This does not upgrade or rewrite the stored roll. Print sizes and bleed are covered by the triangle://docs/export-and-print resource.'
      ].join(' '),
      inputSchema: z.object({
        rollId: z.string().min(1),
        width: previewWidth.optional(),
        size: z
          .string()
          .min(1)
          .optional()
          .describe(`Print preset (${PRINT_PRESET_IDS.join(', ')}) or custom WxH, e.g. 8.5x11 or 210x297mm`),
        units: z
          .enum(['in', 'mm'])
          .optional()
          .describe('Units for a custom size that does not name one; defaults to in'),
        orientation: z
          .enum(['portrait', 'landscape'])
          .optional()
          .describe('Landscape swaps the trim width and height; defaults to portrait'),
        dpi: z
          .number()
          .int()
          .min(PRINT_DPI_MIN)
          .max(PRINT_DPI_MAX)
          .optional()
          .describe('Print pixels per inch; defaults to 300'),
        bleed: z.boolean().optional().describe('Extend the background 0.125 in past trim'),
        cropMarks: z.boolean().optional().describe('Draw crop marks outside trim')
      }),
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
      outputSchema: rollRow
    },
    withRecipeErrors(({ rollId, width, size, units, orientation, dpi, bleed, cropMarks }) => {
      if (size === undefined && width !== undefined && (dpi !== undefined || bleed || cropMarks)) {
        throw new McpCallerError('"dpi", "bleed", and "cropMarks" require "size".');
      }
      if (size === undefined && (units !== undefined || orientation !== undefined)) {
        throw new McpCallerError('"units" and "orientation" require "size".');
      }
      if (size !== undefined && width !== undefined) {
        throw new McpCallerError('"width" and "size" are mutually exclusive; pass one of them.');
      }
      const { roll, png } = db().getRollPng(rollId);
      const { recipe } = db().getRevision(roll.recipe, roll.revision);
      const links = [rollLink(rollId, 'png'), rollLink(rollId, 'svg')];
      const artifact = exportRoll({
        canvasWidth: recipe.canvas.width,
        canvasHeight: recipe.canvas.height,
        recipe,
        seed: roll.seed,
        engineVersion: roll.engineVersion,
        rollId,
        recoveryHint: MCP_RERENDER_RECOVERY_HINT,
        storedPng: png,
        storedPngWidth: roll.pngWidth,
        width,
        print: size !== undefined ? { preset: size, units, orientation } : undefined,
        printOptions: size !== undefined ? { dpi, bleed, cropMarks } : undefined,
        format: 'png'
      })[0]!;
      return result(rollRow.parse(roll), [image(artifact.data as Buffer)], links);
    })
  );
};

export const registerUpgradeRoll: RegisterTools = (server, ctx) => {
  const { db } = ctx;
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
};
