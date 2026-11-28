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
  parseExportWidth,
  parseRollFilters,
  type RollFeedApi,
  RollFeedInputError,
  type RollFeedItem,
  type RollFeedPage,
  type RollFilters,
  type RollHttpResult,
  rollDownloadName,
  type StoredRecipeOption
} from '../../shared/rolls/feed.js';
import {
  type LabOpen,
  type LabSource,
  type LabThreadFrame,
  parseCreateRollBody
} from '../../shared/rolls/lab.js';
import { printExportSuffix, resolvePrintExport } from '../../shared/rolls/print.js';
import { parseRerollBody, type RollThreadNode } from '../../shared/rolls/thread.js';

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
      try {
        const print = resolvePrintExport(printQuery ?? null);
        if (print && widthParam) {
          throw new RollFeedInputError('width and size are mutually exclusive; pass one of them.');
        }
        const width = print ? undefined : parseExportWidth(widthParam);
        const { roll, png } = store.getRollPng(rollId);
        const body = print
          ? renderPng(renderPrintSvg(sceneFor(store, roll, print.widthPx), print, { unit: 'pixel' }))
          : width === undefined || width === roll.pngWidth
            ? png
            : renderPng(renderSvg(sceneFor(store, roll, width)), { width });
        return {
          kind: 'file' as const,
          body: new Uint8Array(body),
          contentType: 'image/png',
          filename: rollDownloadName(
            roll.recipe,
            roll.seed,
            'png',
            print ? printExportSuffix(print) : undefined
          )
        };
      } catch (error) {
        return failure(error, 'Could not export that PNG.');
      }
    },

    svg(rollId, widthParam, printQuery) {
      try {
        const print = resolvePrintExport(printQuery ?? null);
        if (print && widthParam) {
          throw new RollFeedInputError('width and size are mutually exclusive; pass one of them.');
        }
        const width = print ? undefined : parseExportWidth(widthParam);
        const { roll } = store.getRollPng(rollId);
        const item = feedItem(store, rollId);
        const svg = print
          ? renderPrintSvg(sceneFor(store, roll, print.widthPx), print)
          : sizedSvg(
              renderSvg(sceneFor(store, roll, width ?? item.canvasWidth)),
              width,
              item.canvasWidth,
              item.canvasHeight
            );
        return {
          kind: 'file' as const,
          body: svg,
          contentType: 'image/svg+xml; charset=utf-8',
          filename: rollDownloadName(
            roll.recipe,
            roll.seed,
            'svg',
            print ? printExportSuffix(print) : undefined
          )
        };
      } catch (error) {
        return failure(error, 'Could not export that SVG.');
      }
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
