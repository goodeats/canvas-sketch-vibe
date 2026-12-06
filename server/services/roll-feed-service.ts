import {
  assertItemBudget,
  assertReleasedEngine,
  ENGINE_VERSION,
  engineAppliesItemBudget,
  generate,
  generatePinned,
  MCP_RERENDER_RECOVERY_HINT,
  MissingEngineError,
  newSeed,
  parseRecipe,
  RecipeError,
  renderPlotSvg,
  renderPrintSvg,
  renderSvg,
  resolveRecipeBase,
  UnresolvedEnginePinError
} from '@canvas-sketch-vibe/triangle-core';
import { renderPng } from '@canvas-sketch-vibe/triangle-core/png';
import { listPresets } from '@canvas-sketch-vibe/triangle-core/presets';
import {
  type RecipeStore,
  ROLL_FEED_DEFAULT_LIMIT,
  StoreError
} from '@canvas-sketch-vibe/triangle-core/store';
import {
  buildRollDownloadName,
  createExportMetadata,
  embedSvgMetadata,
  exportSidecarJson,
  type LabExportBody,
  parseExportWidth,
  parseRollFilters,
  type RollExportOptions,
  type RollFeedApi,
  RollFeedInputError,
  type RollFeedItem,
  type RollFeedPage,
  type RollFilters,
  type RollHttpResult,
  type StoredRecipeOption
} from '../../shared/rolls/feed.js';
import {
  type LabOpen,
  type LabSource,
  type LabThreadFrame,
  parseCreateRollBody
} from '../../shared/rolls/lab.js';
import { embedPngMetadata } from '../../shared/rolls/png-metadata.js';
import { resolvePrintExport } from '../../shared/rolls/print.js';
import { parseRerollBody, type RollThreadNode } from '../../shared/rolls/thread.js';
import { pngToJpg, pngToWebp } from '../export/raster.js';

const json = (body: unknown, status = 200, allow?: string): RollHttpResult => ({
  kind: 'json',
  status,
  body,
  ...(allow ? { allow } : {})
});

function messageOf(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

function recipeIssues(error: RecipeError): { path: string; message: string }[] {
  return error.issues.map((issue) => ({
    path: issue.path.map((part) => String(part)).join('.'),
    message: issue.message
  }));
}

function failure(error: unknown, fallback: string): RollHttpResult {
  if (error instanceof RecipeError) return json({ message: error.message, issues: recipeIssues(error) }, 400);
  if (error instanceof RollFeedInputError) return json({ message: error.message }, 400);
  if (error instanceof MissingEngineError || error instanceof UnresolvedEnginePinError) {
    return json({ message: error.message }, 409);
  }
  if (error instanceof StoreError && error.message.includes('needs a name')) {
    return json(
      { message: error.message, issues: [{ path: 'name', message: 'Add a name before saving.' }] },
      400
    );
  }
  if (error instanceof StoreError) {
    const status = error.message.includes('cursor') ? 400 : error.status;
    return json({ message: error.message }, status);
  }
  if (error instanceof Error && error.message.startsWith('engine ')) {
    return json({ message: error.message }, 400);
  }
  return json({ message: messageOf(error, fallback) }, 500);
}

function feedItem(store: RecipeStore, rollId: string): RollFeedItem {
  return store.getRollFeed(rollId);
}

function pageOf(
  store: RecipeStore,
  filters: RollFilters,
  refreshedAt: string,
  error: string | null
): RollFeedPage {
  if (error) {
    return {
      rolls: [],
      nextCursor: null,
      filters,
      recipes: recipesOf(store),
      engines: enginesOf(store),
      refreshedAt,
      error
    };
  }
  const page = store.listRollFeed({
    recipe: filters.recipe || undefined,
    starred: filters.starred ? true : undefined,
    engine: filters.engine || undefined,
    q: filters.q || undefined,
    cursor: filters.cursor || undefined,
    limit: filters.limit ?? ROLL_FEED_DEFAULT_LIMIT
  });
  return {
    rolls: page.rolls,
    nextCursor: page.nextCursor,
    filters,
    recipes: recipesOf(store),
    engines: enginesOf(store),
    refreshedAt,
    error: null
  };
}

function recipesOf(store: RecipeStore): StoredRecipeOption[] {
  try {
    return store.listRecipes();
  } catch {
    return [];
  }
}

function enginesOf(store: RecipeStore): string[] {
  try {
    return store.listRollEngines();
  } catch {
    return [];
  }
}

function sizedSvg(svg: string, width: number | undefined, canvasWidth: number, canvasHeight: number): string {
  if (width === undefined || width === canvasWidth) return svg;
  const height = Math.max(1, Math.round((width * canvasHeight) / canvasWidth));
  return svg.replace(/^(<svg\b[^>]*?)\swidth="\d+"\sheight="\d+"/, `$1 width="${width}" height="${height}"`);
}

type ExportBuild = {
  body: Uint8Array | string;
  contentType: string;
  filename: string;
  disposition: 'inline' | 'attachment';
  background: string;
  pngBytes?: Uint8Array;
};

function syncExportRoll(store: RecipeStore, rollId: string, options: RollExportOptions): RollHttpResult {
  try {
    return fileResult(buildStoredRollExport(store, rollId, options));
  } catch (error) {
    return failure(error, 'Could not export that roll.');
  }
}

async function exportRollResult(
  store: RecipeStore,
  rollId: string,
  options: RollExportOptions
): Promise<RollHttpResult> {
  try {
    const built = buildStoredRollExport(store, rollId, options);
    return fileResult(await maybeRasterize(built, options));
  } catch (error) {
    return failure(error, 'Could not export that roll.');
  }
}

async function exportLabResult(store: RecipeStore, body: unknown): Promise<RollHttpResult> {
  try {
    const input = parseLabExportBody(body);
    const built = buildLabExport(store, input);
    if (input.sidecar) {
      return fileResult(built);
    }
    return fileResult(
      await maybeRasterize(built, {
        format: input.format,
        includeMetadata: input.includeMetadata,
        quality: input.quality,
        disposition: 'attachment'
      })
    );
  } catch (error) {
    return failure(error, 'Could not export that Lab preview.');
  }
}

function fileResult(built: ExportBuild): RollHttpResult {
  return {
    kind: 'file',
    body: built.body,
    contentType: built.contentType,
    filename: built.filename,
    disposition: built.disposition
  };
}

async function maybeRasterize(built: ExportBuild, options: RollExportOptions): Promise<ExportBuild> {
  if (options.format !== 'webp' && options.format !== 'jpg') return built;
  const png = built.pngBytes;
  if (!png) throw new RollFeedInputError(`${options.format} export needs a PNG source.`);
  const quality = options.quality ?? 90;
  const body =
    options.format === 'webp'
      ? await pngToWebp(png, { quality })
      : await pngToJpg(png, { quality, background: built.background });
  return {
    ...built,
    body,
    contentType: options.format === 'webp' ? 'image/webp' : 'image/jpeg',
    pngBytes: undefined
  };
}

function buildStoredRollExport(store: RecipeStore, rollId: string, options: RollExportOptions): ExportBuild {
  const print = resolvePrintExport(options.print ?? null);
  if (print && options.width) {
    throw new RollFeedInputError('width and size are mutually exclusive; pass one of them.');
  }
  if (options.plot && options.format !== 'svg') {
    throw new RollFeedInputError('plot=1 is only valid on SVG exports.');
  }
  const width = print ? undefined : parseExportWidth(options.width ?? null);
  const { roll, png } = store.getRollPng(rollId);
  const item = feedItem(store, rollId);
  const stored = store.getRevision(roll.recipe, roll.revision);
  const disposition = options.disposition ?? 'inline';
  const includeMetadata = options.includeMetadata === true;
  const background =
    typeof stored.recipe.canvas.background === 'string' ? stored.recipe.canvas.background : '#ffffff';

  const widthPx = print ? print.widthPx : (width ?? item.canvasWidth);
  const heightPx = print
    ? print.heightPx
    : Math.max(1, Math.round((widthPx * item.canvasHeight) / item.canvasWidth));

  const filename = buildRollDownloadName({
    title: roll.recipe,
    seed: roll.seed,
    widthPx,
    heightPx,
    extension: options.format,
    prefix: options.prefix,
    dpi: print?.dpi,
    plot: options.plot === true,
    bleed: print?.bleed,
    marks: print?.cropMarks
  });

  if (options.format === 'json') {
    const payload = createExportMetadata({
      recipe: stored.json,
      seed: roll.seed,
      engineVersion: roll.engineVersion,
      rollId: roll.id
    });
    return {
      body: exportSidecarJson(payload),
      contentType: 'application/json; charset=utf-8',
      filename,
      disposition: 'attachment',
      background
    };
  }

  if (options.format === 'svg') {
    let svg: string;
    if (print) {
      const scene = sceneFor(store, roll, print.widthPx);
      svg = options.plot
        ? renderPlotSvg(scene, { widthIn: print.widthIn, heightIn: print.heightIn })
        : renderPrintSvg(scene, print);
    } else {
      const scene = sceneFor(store, roll, width ?? item.canvasWidth);
      svg = options.plot
        ? renderPlotSvg(scene)
        : sizedSvg(renderSvg(scene), width, item.canvasWidth, item.canvasHeight);
    }
    if (includeMetadata) {
      svg = embedSvgMetadata(
        svg,
        createExportMetadata({
          recipe: stored.json,
          seed: roll.seed,
          engineVersion: roll.engineVersion,
          rollId: roll.id
        })
      );
    }
    return {
      body: svg,
      contentType: 'image/svg+xml; charset=utf-8',
      filename,
      disposition,
      background
    };
  }

  let pngBytes: Uint8Array;
  if (print) {
    pngBytes = new Uint8Array(
      renderPng(renderPrintSvg(sceneFor(store, roll, print.widthPx), print, { unit: 'pixel' }))
    );
  } else if (width === undefined || width === roll.pngWidth) {
    pngBytes = new Uint8Array(png);
  } else {
    pngBytes = new Uint8Array(renderPng(renderSvg(sceneFor(store, roll, width)), { width }));
  }

  if (includeMetadata) {
    pngBytes = embedPngMetadata(
      pngBytes,
      createExportMetadata({
        recipe: stored.json,
        seed: roll.seed,
        engineVersion: roll.engineVersion,
        rollId: roll.id
      })
    );
  }

  return {
    body: pngBytes,
    contentType: 'image/png',
    filename,
    disposition,
    background,
    pngBytes
  };
}

function parseLabExportBody(body: unknown): LabExportBody & { format: NonNullable<LabExportBody['format']> } {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new RollFeedInputError('Lab export needs a JSON object body.');
  }
  const record = body as Record<string, unknown>;
  if (typeof record.seed !== 'string' || record.seed.trim() === '') {
    throw new RollFeedInputError('seed is required.');
  }
  if (typeof record.engineVersion !== 'string' || record.engineVersion.trim() === '') {
    throw new RollFeedInputError('engineVersion is required.');
  }
  const format =
    record.format === 'png' ||
    record.format === 'svg' ||
    record.format === 'webp' ||
    record.format === 'jpg' ||
    record.format === 'json'
      ? record.format
      : 'png';
  return {
    recipe: record.recipe,
    seed: record.seed.trim(),
    engineVersion: record.engineVersion.trim(),
    name: typeof record.name === 'string' ? record.name : null,
    format,
    width: typeof record.width === 'number' ? record.width : null,
    scale: typeof record.scale === 'number' ? record.scale : null,
    size: typeof record.size === 'string' ? record.size : null,
    dpi: typeof record.dpi === 'number' ? record.dpi : null,
    bleed: record.bleed === true,
    cropMarks: record.cropMarks === true,
    plot: record.plot === true,
    includeMetadata: record.includeMetadata !== false,
    quality: typeof record.quality === 'number' ? record.quality : 90,
    prefix: typeof record.prefix === 'string' ? record.prefix : null,
    sidecar: record.sidecar === true
  };
}

function buildLabExport(
  store: RecipeStore,
  input: LabExportBody & { format: NonNullable<LabExportBody['format']> }
): ExportBuild {
  if (input.plot && input.format !== 'svg') {
    throw new RollFeedInputError('plot is only valid for SVG exports.');
  }
  const recipeJson = resolveRecipeBase(input.recipe, (rollId) => store.getRollScene(rollId));
  const recipe = parseRecipe(recipeJson);
  assertReleasedEngine(input.engineVersion);
  if (engineAppliesItemBudget(input.engineVersion)) assertItemBudget(recipe);
  const scene = generate(recipe, input.seed, input.engineVersion);
  const title =
    (typeof input.name === 'string' && input.name.trim()) ||
    (typeof recipe.name === 'string' && recipe.name.trim()) ||
    'lab';
  const background = recipe.canvas.background || '#ffffff';
  const print = input.size
    ? resolvePrintExport({
        size: input.size,
        dpi: input.dpi != null ? String(input.dpi) : null,
        bleed: input.bleed ? '1' : null,
        crop: input.cropMarks ? '1' : null
      })
    : null;
  if (print && (input.width != null || input.scale != null)) {
    throw new RollFeedInputError('print size and width/scale are mutually exclusive.');
  }

  let widthPx = recipe.canvas.width;
  let heightPx = recipe.canvas.height;
  if (print) {
    widthPx = print.widthPx;
    heightPx = print.heightPx;
  } else if (input.width != null) {
    widthPx = parseExportWidth(String(input.width)) ?? recipe.canvas.width;
    heightPx = Math.max(1, Math.round((widthPx * recipe.canvas.height) / recipe.canvas.width));
  } else if (input.scale != null) {
    widthPx = Math.max(1, Math.round(recipe.canvas.width * input.scale));
    heightPx = Math.max(1, Math.round(recipe.canvas.height * input.scale));
    parseExportWidth(String(widthPx));
  }

  const filename = buildRollDownloadName({
    title,
    seed: input.seed,
    widthPx,
    heightPx,
    extension: input.sidecar || input.format === 'json' ? 'json' : input.format,
    prefix: input.prefix,
    dpi: print?.dpi,
    plot: input.plot === true,
    bleed: print?.bleed,
    marks: print?.cropMarks
  });

  const payload = createExportMetadata({
    recipe: recipeJson,
    seed: input.seed,
    engineVersion: scene.engineVersion,
    rollId: null
  });

  if (input.sidecar || input.format === 'json') {
    return {
      body: exportSidecarJson(payload),
      contentType: 'application/json; charset=utf-8',
      filename,
      disposition: 'attachment',
      background
    };
  }

  if (input.format === 'svg') {
    let svg: string;
    if (print) {
      svg = input.plot
        ? renderPlotSvg(scene, { widthIn: print.widthIn, heightIn: print.heightIn })
        : renderPrintSvg(scene, print);
    } else {
      svg = input.plot
        ? renderPlotSvg(scene)
        : sizedSvg(
            renderSvg(scene),
            widthPx === recipe.canvas.width ? undefined : widthPx,
            recipe.canvas.width,
            recipe.canvas.height
          );
    }
    if (input.includeMetadata !== false) svg = embedSvgMetadata(svg, payload);
    return {
      body: svg,
      contentType: 'image/svg+xml; charset=utf-8',
      filename,
      disposition: 'attachment',
      background
    };
  }

  const svgSource = print ? renderPrintSvg(scene, print, { unit: 'pixel' }) : renderSvg(scene);
  let pngBytes = new Uint8Array(
    renderPng(svgSource, print || widthPx === recipe.canvas.width ? {} : { width: widthPx })
  );
  if (input.includeMetadata !== false) {
    pngBytes = new Uint8Array(embedPngMetadata(pngBytes, payload));
  }

  return {
    body: pngBytes,
    contentType: 'image/png',
    filename,
    disposition: 'attachment',
    background,
    pngBytes
  };
}

export function createRollFeed(store: RecipeStore): RollFeedApi {
  return {
    currentEngine: ENGINE_VERSION,

    list(url) {
      const filters = parseRollFilters(url);
      const refreshedAt = new Date().toISOString();
      try {
        return pageOf(store, filters, refreshedAt, null);
      } catch (error) {
        return pageOf(store, filters, refreshedAt, messageOf(error, 'Could not load rolls.'));
      }
    },

    find(rollId) {
      try {
        return feedItem(store, rollId);
      } catch (error) {
        if (error instanceof StoreError) return null;
        throw error;
      }
    },

    listJson(url) {
      try {
        const page = this.list(url);
        if (page.error) return json({ message: page.error }, 400);
        return json({
          rolls: page.rolls,
          nextCursor: page.nextCursor,
          starred: page.filters.starred,
          recipe: page.filters.recipe,
          engine: page.filters.engine,
          q: page.filters.q
        });
      } catch (error) {
        return failure(error, 'Could not load rolls.');
      }
    },

    getJson(rollId) {
      try {
        return json({ roll: feedItem(store, rollId) });
      } catch (error) {
        return failure(error, 'Could not load that roll.');
      }
    },

    thread(rollId) {
      try {
        return json(store.getRollThread(rollId));
      } catch (error) {
        return failure(error, 'Could not load that thread.');
      }
    },

    reroll(rollId, body) {
      try {
        const { engine } = parseRerollBody(body);
        const parent = feedItem(store, rollId);
        const stored = store.getRevision(parent.recipe, parent.revision);
        const targetEngine = engine === 'current' ? ENGINE_VERSION : parent.engineVersion;
        let revisionId = stored.revisionId;
        let recipe = stored.recipe;
        if (engine === 'current' && parent.engineVersion !== ENGINE_VERSION) {
          const upgraded = store.upgradeRevision(parent.recipe, {
            revision: parent.revision,
            engineVersion: ENGINE_VERSION
          });
          revisionId = upgraded.revision.revisionId;
          recipe = upgraded.revision.recipe;
        }
        const seed = newSeed();
        const scene = generate(recipe, seed, targetEngine);
        const png = renderPng(renderSvg(scene));
        const child = store.addRoll({
          revisionId,
          seed,
          engineVersion: scene.engineVersion,
          itemCount: scene.items.length,
          png,
          pngWidth: recipe.canvas.width,
          scene,
          parentRollId: parent.id
        });
        return json({ roll: feedItem(store, child.id) }, 201);
      } catch (error) {
        return failure(error, 'Could not re-roll that roll.');
      }
    },

    recipesJson() {
      try {
        return json({ recipes: store.listRecipes() });
      } catch (error) {
        return failure(error, 'Could not load recipes.');
      }
    },

    starJson(rollId, body) {
      const starred = body && typeof body === 'object' ? (body as { starred?: unknown }).starred : undefined;
      if (typeof starred !== 'boolean') return json({ message: 'Expected JSON { starred: boolean }.' }, 400);
      try {
        store.setStarred(rollId, starred);
        return json({ roll: feedItem(store, rollId) });
      } catch (error) {
        return failure(error, 'Could not update the star.');
      }
    },

    png(rollId, widthParam, printQuery) {
      return syncExportRoll(store, rollId, {
        format: 'png',
        width: widthParam,
        print: printQuery,
        includeMetadata: false,
        disposition: 'inline'
      });
    },

    svg(rollId, widthParam, printQuery) {
      return syncExportRoll(store, rollId, {
        format: 'svg',
        width: widthParam,
        print: printQuery,
        includeMetadata: false,
        disposition: 'inline'
      });
    },

    async exportRoll(rollId, options) {
      return exportRollResult(store, rollId, options);
    },

    async exportLab(body) {
      return exportLabResult(store, body);
    },

    openLab(url) {
      return openLabDocument(store, url);
    },

    createJson(body) {
      try {
        const input = parseCreateRollBody(body);
        const recipeJson = resolveRecipeBase(input.recipe, (rollId) => store.getRollScene(rollId));
        const recipe = parseRecipe(recipeJson);
        assertReleasedEngine(input.engineVersion);
        if (engineAppliesItemBudget(input.engineVersion)) assertItemBudget(recipe);
        const scene = generate(recipe, input.seed, input.engineVersion);
        const saved = store.saveRecipe(recipeJson, {
          name: input.name ?? recipe.name,
          engineVersion: input.engineVersion
        });
        const png = renderPng(renderSvg(scene));
        const roll = store.addRoll({
          revisionId: saved.revision.revisionId,
          seed: input.seed,
          engineVersion: scene.engineVersion,
          itemCount: scene.items.length,
          png,
          pngWidth: recipe.canvas.width,
          scene,
          parentRollId: input.parentRollId
        });
        return json({ roll: feedItem(store, roll.id) }, 201);
      } catch (error) {
        return failure(error, 'Could not save that roll.');
      }
    }
  };
}

function withPresetName(recipe: unknown, name: string): unknown {
  const copy = structuredClone(recipe);
  if (typeof copy === 'object' && copy !== null && !Array.isArray(copy)) {
    const record = copy as { name?: unknown };
    if (typeof record.name !== 'string' || record.name.trim() === '') record.name = name;
  }
  return copy;
}

function openLabDocument(store: RecipeStore, url: URL): LabOpen {
  const rollId = url.searchParams.get('rollId')?.trim() ?? '';
  const recipeRef = rollId ? '' : (url.searchParams.get('recipe')?.trim() ?? '');
  const presetName = rollId || recipeRef ? '' : (url.searchParams.get('preset')?.trim() ?? '');
  const presets = listPresets().map((preset) => ({ name: preset.name, description: preset.description }));
  const recipes = recipesOf(store);
  try {
    if (rollId) {
      const roll = feedItem(store, rollId);
      const stored = store.getRevision(roll.recipe, roll.revision);
      const source: LabSource = {
        kind: 'roll',
        recipe: stored.json,
        seed: roll.seed,
        engineVersion: roll.engineVersion,
        parentRollId: roll.id,
        name: roll.recipe
      };
      return { presets, recipes, source, threadFrames: lineageFrames(store, rollId), error: null };
    }
    if (recipeRef) {
      const stored = store.getRevision(recipeRef);
      const source: LabSource = {
        kind: 'recipe',
        recipe: stored.json,
        seed: newSeed(),
        engineVersion: stored.engineVersion,
        parentRollId: null,
        name: stored.name
      };
      return { presets, recipes, source, error: null };
    }
    if (presetName) {
      const preset = listPresets().find((item) => item.name === presetName);
      if (!preset) return { presets, recipes, source: null, error: `No preset named "${presetName}".` };
      const source: LabSource = {
        kind: 'preset',
        recipe: withPresetName(preset.recipe, preset.name),
        seed: newSeed(),
        engineVersion: ENGINE_VERSION,
        parentRollId: null,
        name: preset.name
      };
      return { presets, recipes, source, error: null };
    }
    return { presets, recipes, source: null, error: null };
  } catch (error) {
    return { presets, recipes, source: null, error: messageOf(error, 'Could not open Lab.') };
  }
}

/** Ancestors from the root, then the focused roll and its replies (other branches stay collapsed). */
function lineageFrames(store: RecipeStore, rollId: string): LabThreadFrame[] {
  const thread = store.getRollThread(rollId);
  const replyTree = (node: RollThreadNode): RollThreadNode[] => [node, ...node.children.flatMap(replyTree)];
  const nodes = [...thread.ancestors, ...replyTree({ ...thread.roll, children: thread.children })];
  return nodes.map((node) => {
    const item = store.getRollFeed(node.id);
    return {
      id: node.id,
      seed: node.seed,
      canvasWidth: item.canvasWidth,
      canvasHeight: item.canvasHeight
    };
  });
}

function sceneFor(
  store: RecipeStore,
  roll: { id: string; recipe: string; revision: number; seed: string; engineVersion: string },
  width: number
) {
  const { recipe } = store.getRevision(roll.recipe, roll.revision);
  return generatePinned(recipe, roll.seed, roll.engineVersion, {
    rollId: roll.id,
    width,
    recoveryHint: MCP_RERENDER_RECOVERY_HINT
  });
}
