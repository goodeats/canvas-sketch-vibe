import {
  ENGINE_VERSION,
  generatePinned,
  MCP_RERENDER_RECOVERY_HINT,
  parseRecipe,
  renderSvg,
  resolveRecipeBase
} from '@canvas-sketch-vibe/triangle-core';
import { ENGINE_RELEASE_CATALOG } from '@canvas-sketch-vibe/triangle-core/engine-info';
import { StoreError } from '@canvas-sketch-vibe/triangle-core/store';
import {
  McpServer,
  type ResourceLink,
  ResourceNotFoundError,
  ResourceTemplate
} from '@modelcontextprotocol/server';
import { z } from 'zod';
import { type AppStore, openAppStore } from '../../../server/persistence/index.js';
import { resolveArtifactSigningSecret } from '../../../server/services/mcp-artifact-access.js';
import { createMcpArtifactStore } from '../../../server/services/mcp-artifact-store.js';
import { buildRollDownloadName } from '../../../shared/rolls/export.js';
import { capabilities } from './capabilities.js';
import { DOCS_RESOURCES, docResourceUri, readDocMarkdown } from './docs-resources.js';
import { McpCallerError } from './mcp-caller-error.js';
import {
  canonicalBaseUrl,
  inlineStoreName,
  LOCAL_PUBLIC_BASE_URL,
  MCP_HTTP_MAX_REQUEST_BODY_BYTES,
  MCP_LIST_DEFAULT_LIMIT,
  MCP_LIST_MAX_LIMIT,
  MCP_MAX_TOOL_INPUT_ELEMENTS,
  MCP_RESOURCE_LIST_LIMIT,
  MCP_ROLL_PREVIEW_WIDTH_BUDGET,
  REMOTE_ROLL_PREVIEW_DEFAULT_WIDTH,
  ROLL_PREVIEW_DEFAULT_WIDTH,
  rollAssetUrl,
  SERVER_NAME,
  type ToolContext
} from './server-helpers.js';
import { registerTools } from './tools/register-tools.js';

export {
  LOCAL_PUBLIC_BASE_URL,
  MCP_HTTP_MAX_REQUEST_BODY_BYTES,
  MCP_LIST_DEFAULT_LIMIT,
  MCP_LIST_MAX_LIMIT,
  MCP_MAX_TOOL_INPUT_ELEMENTS,
  MCP_RESOURCE_LIST_LIMIT,
  MCP_ROLL_PREVIEW_WIDTH_BUDGET,
  REMOTE_ROLL_PREVIEW_DEFAULT_WIDTH,
  ROLL_PREVIEW_DEFAULT_WIDTH,
  SERVER_NAME
};

export interface CreateServerOptions {
  /** SQLite file; defaults to $ART_DB_PATH or data/art.sqlite. Opened on first use. */
  scopes?: readonly import('../../../shared/mcp-grants.js').Scope[];
  dbPath?: string;
  /**
   * Streamable HTTP / remote client. Uses a smaller `roll` preview width by default and
   * documents the response budgets the same way, but the hard limits apply everywhere.
   */
  remote?: boolean;
  /** Hosted run_batch admission check, in seconds. */
  batchRetryAfter?: ToolContext['batchRetryAfter'];
  /**
   * Public origin used to build `resource_link` URLs and HTTPS roll resources, for example
   * `https://traingles.com`. HTTP sets it from the request (trusted proxy aware); stdio falls
   * back to `APP_ORIGIN` or the local dev host.
   */
  publicBaseUrl?: string;
  /** Optional override for the GIF upload / retile artifact store (tests). */
  artifacts?: import('../../../server/services/mcp-artifact-store.js').McpArtifactStore;
  /** HMAC secret for private retile GIF URLs (usually SESSION_SECRET). */
  artifactSignSecret?: string;
}

/** One server instance per connection; the store is opened lazily and closed with the server. */
export function createServer(options: CreateServerOptions = {}): McpServer {
  const server = new McpServer(
    { name: SERVER_NAME, version: ENGINE_VERSION },
    { maxToolInputElements: MCP_MAX_TOOL_INPUT_ELEMENTS }
  );
  const defaultPreviewWidth = options.remote ? REMOTE_ROLL_PREVIEW_DEFAULT_WIDTH : ROLL_PREVIEW_DEFAULT_WIDTH;
  const publicBaseUrl = canonicalBaseUrl(options.publicBaseUrl ?? process.env.APP_ORIGIN);

  let store: AppStore | undefined;
  const db = () => {
    store ??= openAppStore(options.dbPath);
    return store;
  };
  const artifacts = options.artifacts ?? createMcpArtifactStore(options.dbPath);
  server.server.onclose = () => store?.close();

  const rollLink = (rollId: string, format: 'png' | 'svg'): ResourceLink => {
    let name = `${rollId}.${format}`;
    try {
      const item = db().getRollFeed(rollId);
      name = buildRollDownloadName({
        title: item.recipe,
        seed: item.seed,
        widthPx: item.canvasWidth,
        heightPx: item.canvasHeight,
        extension: format
      });
    } catch {
      // Fall back to the roll id when the feed row is missing.
    }
    return {
      type: 'resource_link',
      uri: `${rollAssetUrl(publicBaseUrl, rollId, format)}?download=1`,
      name,
      description: `Stored roll ${rollId} as ${format.toUpperCase()}`,
      mimeType: format === 'png' ? 'image/png' : 'image/svg+xml'
    };
  };

  /**
   * How-it-works Markdown is a small, stable set, so it is registered as static
   * resources ahead of the roll template. `resources/list` emits static resources
   * before template resources, which keeps the docs first even when the roll
   * library is full.
   */
  for (const doc of DOCS_RESOURCES) {
    server.registerResource(
      doc.slug,
      docResourceUri(doc.slug),
      {
        title: doc.title,
        description: `How-it-works Markdown for ${doc.route}, same as the app. Read it as text/markdown.`,
        mimeType: 'text/markdown'
      },
      (uri) => {
        const text = readDocMarkdown(doc.slug);
        if (text === undefined)
          throw new ResourceNotFoundError(uri.href, `Unknown docs resource ${doc.slug}`);
        return { contents: [{ uri: uri.href, mimeType: 'text/markdown' as const, text }] };
      }
    );
  }
  server.registerResource(
    'capabilities',
    'triangle://capabilities',
    {
      title: 'Engine capabilities',
      description: 'Latest engine limits, layout styles, design types and recent features.',
      mimeType: 'application/json'
    },
    (uri) => ({
      contents: [{ uri: uri.href, mimeType: 'application/json' as const, text: JSON.stringify(capabilities) }]
    })
  );
  server.registerResource(
    'engines',
    'triangle://engines',
    {
      title: 'Engine releases',
      description: 'Released engine pins, UTC landing dates, and feature gates as JSON.',
      mimeType: 'application/json'
    },
    (uri) => ({
      contents: [
        { uri: uri.href, mimeType: 'application/json' as const, text: JSON.stringify(ENGINE_RELEASE_CATALOG) }
      ]
    })
  );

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
          .rolls.flatMap((roll) => {
            let pngName = `${roll.id}.png`;
            let svgName = `${roll.id}.svg`;
            try {
              const feed = db().getRollFeed(roll.id);
              pngName = buildRollDownloadName({
                title: feed.recipe,
                seed: feed.seed,
                widthPx: feed.canvasWidth,
                heightPx: feed.canvasHeight,
                extension: 'png'
              });
              svgName = buildRollDownloadName({
                title: feed.recipe,
                seed: feed.seed,
                widthPx: feed.canvasWidth,
                heightPx: feed.canvasHeight,
                extension: 'svg'
              });
            } catch {
              // Keep the roll-id fallback.
            }
            return [
              {
                uri: `${rollAssetUrl(publicBaseUrl, roll.id, 'png')}?download=1`,
                name: pngName,
                title: `${roll.recipe} roll ${roll.id} (PNG)`,
                description: `Stored PNG for seed ${roll.seed}, engine ${roll.engineVersion}.`,
                mimeType: 'image/png'
              },
              {
                uri: `${rollAssetUrl(publicBaseUrl, roll.id, 'svg')}?download=1`,
                name: svgName,
                title: `${roll.recipe} roll ${roll.id} (SVG)`,
                description: `SVG re-rendered with the roll's pinned engine ${roll.engineVersion}.`,
                mimeType: 'image/svg+xml'
              }
            ];
          })
      })
    }),
    {
      title: 'Roll images',
      description:
        'Stored roll PNG and SVG at the same HTTPS paths the app serves. Read either URI to get the bytes.'
    },
    (uri, variables) => {
      const rollId = String(variables.rollId ?? '');
      // Clickable export links append ?download=1; resources/read still matches the path.
      const format = String(variables.format ?? '').split('?')[0] ?? '';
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
        'The make-art loop: start from a preset, edit the fewest recipe fields, roll 3–4 previews, look at them, keep and star a keeper, then export. Mirrors the first-image guide resource triangle://docs/first-image.',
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
              '2. Edit the fewest recipe fields for the idea. Prefer ranges (size.min/max, rotate.min/max, palette weighting via { color, weight } (engine 2.13.0) or repeating hexes) over fixed values.',
              '3. Call roll with count 3–4 and width 512 (384 hosted), then actually look at the images before replying. count × width must stay ≤ 8192 preview pixels.',
              '4. Say what changed and what you see. If it misses the ask, adjust and roll again without asking me first.',
              '5. Keep the recipe and rolls (save defaults to true). Star the keeper with star_roll; list_rolls with starred true is the portfolio.',
              '6. Export with get_roll_image (omit width for the stored PNG, or pass a width for print size). A seed only reproduces with the same recipe revision and its pinned engine, so quote the roll id and seed.',
              '',
              'Rules: never edit stored revisions or fixtures; save a new revision. Tool errors name the exact recipe path to fix. Read triangle://docs/recipes for fields and triangle://docs/first-image for the worked example (resources/list lists every allowlisted how-it-works doc).'
            ].join('\n')
          }
        }
      ]
    })
  );

  /** Load `recipe.base.rollId` from this store before parse/generate (hosted MCP boundary). */
  const resolveBase = (recipe: unknown): unknown =>
    resolveRecipeBase(recipe, (rollId) => db().getRollScene(rollId));

  /** Inline recipes are written unless the caller passes save=false. Unnamed ones get a stable store name. */
  const resolveRecipe = (input: { recipe?: unknown; name?: string; save: boolean }) => {
    if ((input.recipe === undefined) === (input.name === undefined)) {
      throw new McpCallerError('pass exactly one of "recipe" (inline JSON) or "name" (a stored recipe)');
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

  const ctx: ToolContext = {
    db,
    defaultPreviewWidth,
    batchRetryAfter: options.batchRetryAfter,
    publicBaseUrl,
    rollLink,
    resolveBase,
    resolveRecipe,
    artifacts,
    artifactSignSecret: options.artifactSignSecret ?? resolveArtifactSigningSecret()
  };

  registerTools(server, ctx, options.scopes);

  return server;
}
export { draftRecipe, tweakRecipe } from './tools/draft-recipe.js';
