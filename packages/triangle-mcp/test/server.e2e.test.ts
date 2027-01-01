import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  ENGINE_VERSION,
  generate,
  ITEM_BUDGET,
  MAX_PNG_BASE64_CHARS,
  MAX_PNG_DECODED_BYTES,
  MAX_PNG_EDGE,
  MCP_RERENDER_RECOVERY_HINT,
  parseRecipe,
  recipeV1,
  renderSvg,
  type Scene
} from '@canvas-sketch-vibe/triangle-core';
import { ENGINE_RELEASE_CATALOG } from '@canvas-sketch-vibe/triangle-core/engine-info';
import { renderPng } from '@canvas-sketch-vibe/triangle-core/png';
import { HOSTED_SEQUENCE_OUTPUT_MAX_BYTES } from '@canvas-sketch-vibe/triangle-core/sequence';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import Database from 'better-sqlite3';
import { PNG } from 'pngjs';
import { afterEach, describe, expect, it } from 'vitest';
import { IN_APP_DOC_FILES } from '../../../shared/docs/in-app-doc-files.js';
import {
  LOCAL_PUBLIC_BASE_URL,
  MCP_HTTP_MAX_REQUEST_BODY_BYTES,
  MCP_MAX_TOOL_INPUT_ELEMENTS,
  MCP_ROLL_PREVIEW_WIDTH_BUDGET
} from '../src/create-server.js';

const packageRoot = join(import.meta.dirname, '..');
const tsx = join(packageRoot, '..', '..', 'node_modules', '.bin', 'tsx');
const server = join(packageRoot, 'src', 'server.ts');
const goldenScene = JSON.parse(
  readFileSync(
    join(packageRoot, '..', 'triangle-core', 'fixtures', 'engine-compat', '1.0.0', 'grid-minimal.scene.json'),
    'utf8'
  )
) as Scene;

type Content = { type: string; text?: string; data?: string; mimeType?: string; uri?: string; name?: string };
type ToolResult = { content: Content[]; structuredContent?: unknown; isError?: boolean };
type RecipeJson = { layers: { designs: Record<string, unknown> }[] };
type Preset = { name: string; recipe: RecipeJson };
type Roll = { seed: string; rollId: string; recipe?: string; revision?: number; engineVersion?: string };
type RollRow = { id: string; starred: boolean; engineVersion?: string };
type CallTool = (name: string, args?: Record<string, unknown>) => Promise<ToolResult>;

const structured = <T>(result: ToolResult) => result.structuredContent as T;

async function listPresets(call: CallTool) {
  const { presets } = structured<{ presets: Preset[] }>(await call('list_presets'));
  return presets;
}

const clients: Client[] = [];

async function connect(
  era: 'modern' | 'legacy',
  dbPath = join(mkdtempSync(join(tmpdir(), 'triangle-mcp-')), 'art.sqlite')
) {
  const client = new Client(
    { name: 'triangle-e2e', version: '1.0.0' },
    era === 'modern' ? { versionNegotiation: { mode: { pin: '2026-07-28' } } } : {}
  );
  const env = { ...process.env, ART_DB_PATH: dbPath } as Record<string, string>;
  // The link assertions expect the local default; a developer shell may set APP_ORIGIN.
  delete env.APP_ORIGIN;
  await client.connect(
    new StdioClientTransport({
      command: tsx,
      args: [server],
      env
    })
  );
  clients.push(client);
  const call = async (name: string, args: Record<string, unknown> = {}) =>
    (await client.callTool({ name, arguments: args })) as ToolResult;
  return { client, call, dbPath };
}

function openRollsDb(dbPath: string) {
  const sqlite = new Database(dbPath);
  sqlite.pragma('busy_timeout = 5000');
  return sqlite;
}

function setRollEngine(dbPath: string, rollId: string, engineVersion: string) {
  const sqlite = openRollsDb(dbPath);
  try {
    sqlite.prepare('UPDATE rolls SET engine_version = ? WHERE id = ?').run(engineVersion, rollId);
  } finally {
    sqlite.close();
  }
}

function rollEngine(dbPath: string, rollId: string): string {
  const sqlite = openRollsDb(dbPath);
  try {
    const row = sqlite.prepare('SELECT engine_version AS engine FROM rolls WHERE id = ?').get(rollId) as {
      engine: string;
    };
    return row.engine;
  } finally {
    sqlite.close();
  }
}

const pngWidth = (block: Content) => Buffer.from(block.data ?? '', 'base64').readUInt32BE(16);
const pngHeight = (block: Content) => Buffer.from(block.data ?? '', 'base64').readUInt32BE(20);

afterEach(async () => {
  await Promise.all(clients.splice(0).map((client) => client.close()));
});

describe('triangle MCP server over stdio', () => {
  it('keeps stdio available beyond the hosted request limit', async () => {
    const { client } = await connect('legacy');
    for (let i = 0; i < 121; i++) await client.ping();
    expect((await client.listTools()).tools.some((tool) => tool.name === 'run_batch')).toBe(true);
  });
  it('speaks protocol 2026-07-28 and advertises the full recipe schema', async () => {
    const { client } = await connect('modern');
    expect(client.getProtocolEra()).toBe('modern');

    const { tools } = await client.listTools();
    expect(tools.map((tool) => tool.name)).toEqual([
      'list_presets',
      'validate_recipe',
      'draft_recipe',
      'tweak_recipe',
      'roll',
      'sequence',
      'retile_gif',
      'save_recipe',
      'list_recipes',
      'get_recipe',
      'list_rolls',
      'star_roll',
      'get_roll_image',
      'upgrade_recipe',
      'upgrade_roll',
      'list_palettes',
      'get_palette',
      'save_palette',
      'rename_palette',
      'delete_palette',
      'apply_palette',
      'list_styles',
      'get_style',
      'save_style',
      'apply_style',
      'run_batch',
      'list_batches',
      'submit_feedback'
    ]);
    // Sequence fetches remote frames and draft_recipe and tweak_recipe call DeepSeek.
    for (const tool of tools) {
      expect(tool.annotations?.openWorldHint, tool.name).toBe(
        tool.name === 'submit_feedback' ||
          tool.name === 'sequence' ||
          tool.name === 'retile_gif' ||
          tool.name === 'draft_recipe' ||
          tool.name === 'tweak_recipe'
      );
    }
    const roll = tools.find((tool) => tool.name === 'roll');
    expect(tools.find((tool) => tool.name === 'list_presets')?.description).toContain('triangle://docs/');
    expect(tools.find((tool) => tool.name === 'validate_recipe')?.description).toContain(
      'triangle://docs/recipes'
    );
    const properties = roll?.inputSchema.properties as
      | Record<string, { properties?: object; default?: unknown }>
      | undefined;
    expect(properties?.save?.default).toBe(true);
    expect(Object.keys(properties?.recipe?.properties ?? {})).toEqual(
      expect.arrayContaining(['schemaVersion', 'canvas', 'layers'])
    );
    expect(roll?.annotations?.readOnlyHint).toBe(false);
    expect(JSON.stringify(roll?.inputSchema)).toContain('rollId');
    expect(JSON.stringify(roll?.inputSchema)).toContain('smootherstep');
    expect(JSON.stringify(roll?.inputSchema)).toContain('2.14.0 wave fields');
    const sequence = tools.find((tool) => tool.name === 'sequence');
    expect(sequence?.annotations?.readOnlyHint).toBe(true);
    expect(sequence?.annotations?.idempotentHint).toBe(true);
    expect(sequence?.annotations?.openWorldHint).toBe(true);
    expect(JSON.stringify(sequence?.inputSchema)).toContain('rollId');
    expect(sequence?.description).toContain(String(MCP_HTTP_MAX_REQUEST_BODY_BYTES));
    expect(sequence?.description).toMatch(/maxRequestBodySize/);
    expect(JSON.stringify(sequence?.inputSchema)).toContain(String(MCP_HTTP_MAX_REQUEST_BODY_BYTES));
    const sequenceProps = sequence?.inputSchema.properties as
      | Record<string, { default?: unknown }>
      | undefined;
    expect(sequenceProps?.fps?.default).toBe(12);
    expect(sequenceProps?.encode?.default).toBe('none');
    const upgradeRecipe = tools.find((tool) => tool.name === 'upgrade_recipe');
    expect(upgradeRecipe?.annotations?.idempotentHint).toBe(false);
    expect(upgradeRecipe?.annotations?.destructiveHint).toBe(false);
  });

  it('still serves 2025-era clients (initialize handshake)', async () => {
    const { client, call } = await connect('legacy');
    expect(client.getProtocolEra()).toBe('legacy');
    const presets = await listPresets(call);
    expect(presets.map((preset) => preset.name)).toContain('green-field');
  });

  it('rolls a preset into PNGs the model can see, with fresh seeds', async () => {
    const { call } = await connect('modern');
    const presets = await listPresets(call);
    const preset = presets.find((p) => p.name === 'green-field');
    const result = await call('roll', { recipe: preset?.recipe, count: 2, width: 256, save: false });
    expect(result.isError).toBeFalsy();
    const images = result.content.filter((block) => block.type === 'image');
    expect(images).toHaveLength(2);
    expect(images.map(pngWidth)).toEqual([256, 256]);
    const { rolls } = structured<{ rolls: Roll[] }>(result);
    expect(new Set(rolls.map((roll) => roll.seed)).size).toBe(2);
    expect(rolls[0]).not.toHaveProperty('rollId');
    expect(result.content.some((block) => block.type === 'resource_link')).toBe(false);
    expect(structured<{ recipes: unknown[] }>(await call('list_recipes')).recipes).toEqual([]);
  });

  it('returns HTTPS resource links and serves them through resources/read, plus the make-art prompt', async () => {
    const { client, call } = await connect('modern');
    const presets = await listPresets(call);
    const preset = presets.find((p) => p.name === 'green-field');
    const rolled = await call('roll', { recipe: preset?.recipe, count: 1, width: 128 });
    const [roll] = structured<{ rolls: Roll[] }>(rolled).rolls;
    expect(roll?.rollId).toEqual(expect.any(String));

    const links = rolled.content.filter((block) => block.type === 'resource_link') as Content[];
    const pngLink = links.find((block) => block.mimeType === 'image/png');
    const svgLink = links.find((block) => block.mimeType === 'image/svg+xml');
    expect(pngLink?.uri).toBe(`${LOCAL_PUBLIC_BASE_URL}/api/rolls/${roll?.rollId}.png?download=1`);
    expect(svgLink?.uri).toBe(`${LOCAL_PUBLIC_BASE_URL}/api/rolls/${roll?.rollId}.svg?download=1`);
    expect(pngLink?.name).toMatch(/^traingles-/);

    const listed = await client.listResources();
    expect(listed.resources.map((resource) => resource.uri)).toEqual(
      expect.arrayContaining([pngLink?.uri, svgLink?.uri])
    );
    const templates = await client.listResourceTemplates();
    expect(templates.resourceTemplates.map((template) => template.uriTemplate)).toContain(
      `${LOCAL_PUBLIC_BASE_URL}/api/rolls/{rollId}.{format}`
    );

    const png = await client.readResource({ uri: pngLink?.uri ?? '' });
    const pngBlob = png.contents[0] as { mimeType?: string; blob?: string };
    expect(pngBlob.mimeType).toBe('image/png');
    expect(Buffer.from(pngBlob.blob ?? '', 'base64').readUInt32BE(16)).toBeGreaterThan(0);
    const svg = await client.readResource({ uri: svgLink?.uri ?? '' });
    expect((svg.contents[0] as { text?: string }).text).toContain('<svg');

    const shown = await call('get_roll_image', { rollId: roll?.rollId });
    expect(shown.content.filter((block) => block.type === 'resource_link').map((block) => block.uri)).toEqual(
      [pngLink?.uri, svgLink?.uri]
    );

    const { prompts } = await client.listPrompts();
    expect(prompts.map((prompt) => prompt.name)).toContain('make-art');
    expect(prompts.find((prompt) => prompt.name === 'make-art')?.description).toContain(
      'triangle://docs/first-image'
    );
    const prompt = await client.getPrompt({ name: 'make-art', arguments: { idea: 'navy with two pinks' } });
    const promptText = (prompt.messages[0]?.content as { text?: string } | undefined)?.text ?? '';
    expect(promptText).toContain('navy with two pinks');
    expect(promptText).toContain('green-field');
    expect(promptText).toContain('triangle://docs/recipes');
    expect(promptText).toContain('triangle://docs/first-image');
    expect(promptText).not.toContain('first-mvp-image');
  });

  it('lists every how-it-works doc ahead of the newest rolls and reads the app Markdown', async () => {
    const { client, call } = await connect('modern');
    const docUris = Object.values(IN_APP_DOC_FILES).map((doc) => `triangle://docs/${doc.slug}`);
    const catalogUri = 'triangle://engines';
    const staticUris = [...docUris, 'triangle://capabilities', catalogUri];

    const empty = await client.listResources();
    expect(empty.resources.map((resource) => resource.uri)).toEqual(staticUris);
    expect(empty.resources[0]).toMatchObject({
      uri: docUris[0],
      name: 'index',
      title: 'Docs',
      mimeType: 'text/markdown'
    });

    const recipes = await client.readResource({ uri: 'triangle://docs/recipes' });
    expect(recipes.contents[0]).toMatchObject({
      uri: 'triangle://docs/recipes',
      mimeType: 'text/markdown'
    });
    expect((recipes.contents[0] as { text?: string }).text).toBe(
      readFileSync(join(packageRoot, '..', '..', 'docs', 'web', 'recipes.md'), 'utf8')
    );

    const firstImage = await client.readResource({ uri: 'triangle://docs/first-image' });
    expect((firstImage.contents[0] as { text?: string }).text).toBe(
      readFileSync(join(packageRoot, '..', '..', 'docs', 'guides', 'first-image', 'README.md'), 'utf8')
    );
    const uri = 'triangle://capabilities';
    const [summary] = (await client.readResource({ uri })).contents;
    expect(summary).toMatchObject({ uri, mimeType: 'application/json' });
    if (!summary || !('text' in summary)) throw new Error('Missing capabilities JSON');
    expect(summary.text.length).toBeLessThanOrEqual(1500);
    expect(JSON.parse(summary.text)).toMatchObject({
      engineVersion: ENGINE_VERSION,
      limits: {
        maxItems: ITEM_BUDGET,
        canvasWidthPx: { min: 1, max: recipeV1.shape.canvas.shape.width.maxValue },
        canvasHeightPx: { min: 1, max: recipeV1.shape.canvas.shape.height.maxValue },
        embeddedPng: {
          maxDecodedBytes: MAX_PNG_DECODED_BYTES,
          maxEdgePx: MAX_PNG_EDGE,
          maxBase64Chars: MAX_PNG_BASE64_CHARS
        }
      },
      layoutStyles: expect.arrayContaining(['grid', 'sierpinski']),
      designTypes: expect.arrayContaining(['layout', 'fill']),
      recentFeatures: expect.arrayContaining([
        { version: ENGINE_VERSION, title: ENGINE_RELEASE_CATALOG.releases.at(-1)?.title }
      ])
    });

    const engineCatalog = await client.readResource({ uri: catalogUri });
    expect(engineCatalog.contents[0]).toMatchObject({
      uri: catalogUri,
      mimeType: 'application/json',
      text: JSON.stringify(ENGINE_RELEASE_CATALOG)
    });

    const presets = await listPresets(call);
    const rolled = await call('roll', {
      recipe: presets.find((preset) => preset.name === 'green-field')?.recipe,
      count: 1,
      width: 64
    });
    expect(rolled.isError).toBeFalsy();
    const listed = await client.listResources();
    expect(listed.resources.slice(0, staticUris.length).map((resource) => resource.uri)).toEqual(staticUris);
    const firstRoll = listed.resources.findIndex((resource) => resource.uri.includes('/api/rolls/'));
    expect(firstRoll).toBe(staticUris.length);

    await expect(client.readResource({ uri: 'triangle://docs/not-a-doc' })).rejects.toThrow();
  });

  it('saves a roll by default and skips the store when save is false', async () => {
    const { call } = await connect('modern');
    const recipe = {
      schemaVersion: 1,
      name: 'default-save',
      canvas: { width: 64, height: 64, background: '#000000' },
      layers: [
        {
          designs: {
            layout: { style: 'random', count: 1 },
            size: { min: 20, max: 20, format: 'percent', basis: 'canvas-width' },
            palette: ['#ffffff'],
            fill: { basis: 'defined', color: '#ffffff' }
          }
        }
      ]
    };
    const saved = await call('roll', { recipe, width: 64 });
    expect(saved.isError).toBeFalsy();
    const [roll] = structured<{ rolls: Roll[] }>(saved).rolls;
    expect(roll?.rollId).toEqual(expect.any(String));
    expect(
      structured<{ rolls: { id: string }[] }>(await call('list_rolls', { name: 'default-save' })).rolls
    ).toHaveLength(1);
    const preview = await call('roll', { recipe, save: false, seed: 'throwaway', width: 64 });
    expect(structured<{ rolls: Roll[] }>(preview).rolls[0]).not.toHaveProperty('rollId');
    expect(
      structured<{ rolls: unknown[] }>(await call('list_rolls', { name: 'default-save' })).rolls
    ).toHaveLength(1);
  });

  it('saves an unnamed inline recipe under a deterministic untitled name', async () => {
    const { call } = await connect('modern');
    const recipe = {
      schemaVersion: 1,
      canvas: { width: 64, height: 64, background: '#000000' },
      layers: [
        {
          designs: {
            layout: { style: 'random', count: 1 },
            size: { min: 20, max: 20, format: 'percent', basis: 'canvas-width' },
            palette: ['#ffffff'],
            fill: { basis: 'defined', color: '#ffffff' }
          }
        }
      ]
    };
    const reordered = {
      layers: recipe.layers,
      canvas: recipe.canvas,
      schemaVersion: recipe.schemaVersion
    };

    const saved = await call('roll', { recipe, width: 64, seed: 'unnamed-a' });
    expect(saved.isError).toBeFalsy();
    const [roll] = structured<{ rolls: Roll[] }>(saved).rolls;
    expect(roll?.recipe).toMatch(/^untitled-[0-9a-f]{16}$/);
    expect(roll?.rollId).toEqual(expect.any(String));
    expect(roll?.revision).toBe(1);

    const again = await call('roll', { recipe: reordered, width: 64, seed: 'unnamed-b' });
    expect(again.isError).toBeFalsy();
    const [second] = structured<{ rolls: Roll[] }>(again).rolls;
    expect(second?.recipe).toBe(roll?.recipe);
    expect(second?.revision).toBe(1);

    const listed = structured<{ rolls: { id: string }[] }>(
      await call('list_rolls', { name: roll?.recipe })
    ).rolls;
    expect(listed.map((row) => row.id).sort()).toEqual([roll?.rollId, second?.rollId].sort());

    const other = {
      ...recipe,
      canvas: { ...recipe.canvas, background: '#111111' }
    };
    const different = await call('roll', { recipe: other, width: 64, seed: 'unnamed-c' });
    const [third] = structured<{ rolls: Roll[] }>(different).rolls;
    expect(third?.recipe).toMatch(/^untitled-[0-9a-f]{16}$/);
    expect(third?.recipe).not.toBe(roll?.recipe);

    const preview = await call('roll', { recipe, save: false, seed: 'throwaway', width: 64 });
    expect(structured<{ rolls: Roll[] }>(preview).rolls[0]).not.toHaveProperty('rollId');
    expect(
      structured<{ rolls: unknown[] }>(await call('list_rolls', { name: roll?.recipe })).rolls
    ).toHaveLength(2);
    expect(
      structured<{ recipes: { name: string }[] }>(await call('list_recipes')).recipes.map((row) => row.name)
    ).toEqual(expect.arrayContaining([roll?.recipe, third?.recipe]));
  });

  it('saves rolls, stars them, and re-renders a stored roll from its seed', async () => {
    const { call } = await connect('modern');
    const presets = await listPresets(call);
    const recipe = presets.find((p) => p.name === 'green-field')?.recipe;
    const saved = await call('roll', { recipe, save: true, width: 200 });
    const [roll] = structured<{ rolls: Roll[] }>(saved).rolls;
    if (!roll) throw new Error('roll returned no rolls');
    expect(roll).toMatchObject({ recipe: 'green-field', revision: 1 });

    expect(structured<RollRow>(await call('star_roll', { rollId: roll.rollId })).starred).toBe(true);
    const starred = structured<{ rolls: RollRow[] }>(await call('list_rolls', { starred: true })).rolls;
    expect(starred.map((row) => row.id)).toEqual([roll.rollId]);

    const stored = await call('get_roll_image', { rollId: roll.rollId });
    const storedPng = stored.content.find((block) => block.type === 'image') as Content;
    expect(pngWidth(storedPng)).toBe(1080);
    const again = await call('roll', { name: 'green-field', seed: roll.seed, width: 1080 });
    expect(again.content.find((block) => block.type === 'image')?.data).toBe(storedPng.data);

    const large = await call('get_roll_image', { rollId: roll.rollId, width: 600 });
    expect(pngWidth(large.content.find((block) => block.type === 'image') as Content)).toBe(600);

    expect(
      structured<{ recipe: RecipeJson }>(await call('get_recipe', { name: 'green-field' })).recipe
    ).toEqual(recipe);
    expect(structured(await call('save_recipe', { recipe }))).toMatchObject({
      revision: 1,
      created: false
    });
  });

  it('prints a stored roll at a custom physical size with the shared normalizer', async () => {
    const { call } = await connect('modern');
    const recipe = {
      schemaVersion: 1,
      name: 'mcp-print-size',
      canvas: { width: 64, height: 64, background: '#000000' },
      layers: [
        {
          designs: {
            layout: { style: 'random', count: 1 },
            size: { min: 20, max: 20, format: 'percent', basis: 'canvas-width' },
            palette: ['#ffffff'],
            fill: { basis: 'defined', color: '#ffffff' }
          }
        }
      ]
    };
    const rolled = await call('roll', { recipe, seed: 'print-size', save: true, width: 64 });
    expect(rolled.isError).toBeFalsy();
    const [roll] = structured<{ rolls: Roll[] }>(rolled).rolls;
    if (!roll?.rollId) throw new Error('roll returned no rollId');

    const printed = await call('get_roll_image', {
      rollId: roll.rollId,
      size: '2x3',
      units: 'in',
      bleed: false
    });
    expect(printed.isError).toBeFalsy();
    const printPng = printed.content.find((block) => block.type === 'image') as Content;
    expect(pngWidth(printPng)).toBe(600);
    expect(pngHeight(printPng)).toBe(900);

    const landscape = await call('get_roll_image', {
      rollId: roll.rollId,
      size: '2x3',
      orientation: 'landscape',
      dpi: 100
    });
    expect(landscape.isError).toBeFalsy();
    const landscapePng = landscape.content.find((block) => block.type === 'image') as Content;
    expect(pngWidth(landscapePng)).toBe(300);
    expect(pngHeight(landscapePng)).toBe(200);

    const stored = await call('get_roll_image', { rollId: roll.rollId });
    expect(pngWidth(stored.content.find((block) => block.type === 'image') as Content)).toBe(64);

    const rejected = await call('get_roll_image', {
      rollId: roll.rollId,
      size: 'poster'
    });
    expect(rejected.isError).toBe(true);
    expect(rejected.content[0]?.text).toContain('unknown print size');
  });

  it.each(['nested-triangle', 'regular-polygon', 'chevron'])('validates and rolls %s', async (shape) => {
    const { call } = await connect('modern');
    const recipe = JSON.parse(
      readFileSync(join(packageRoot, `../triangle-core/fixtures/engines/2.21.0/${shape}.json`), 'utf8')
    );
    expect(structured(await call('validate_recipe', { recipe }))).toMatchObject({ ok: true });
    const rolled = await call('roll', { recipe, seed: 'golden', width: 256 });
    const expected = renderPng(renderSvg(generate(parseRecipe(recipe), 'golden')), { width: 256 });
    expect(rolled.content.find((block) => block.type === 'image')?.data).toBe(expected.toString('base64'));
  });

  it('validates and rolls a seeded flow layout', async () => {
    const { call } = await connect('modern');
    const recipe = JSON.parse(
      readFileSync(join(packageRoot, '../triangle-core/fixtures/engines/2.20.0/flow.json'), 'utf8')
    );
    expect(structured(await call('validate_recipe', { recipe }))).toMatchObject({ ok: true });
    const rolled = await call('roll', { recipe, seed: 'golden', width: 256 });
    const expected = renderPng(renderSvg(generate(parseRecipe(recipe), 'golden')), { width: 256 });
    expect(rolled.content.find((block) => block.type === 'image')?.data).toBe(expected.toString('base64'));
  });

  it('validates, saves, and rolls match-stroke recipes with CLI/MCP same-seed parity', async () => {
    const { call } = await connect('modern');
    const presets = await listPresets(call);
    const preset = presets.find((p) => p.name === 'cyan-outlines');
    expect(preset).toBeTruthy();
    const recipe = preset?.recipe;
    expect(recipe?.layers[0]?.designs.fill).toEqual({ basis: 'match-stroke', colors: ['#00ffff'] });

    const valid = await call('validate_recipe', { recipe });
    expect(valid.isError).toBeFalsy();
    expect(structured(valid)).toMatchObject({ ok: true, schemaVersion: 1, name: 'cyan-outlines' });

    const saved = await call('save_recipe', { recipe });
    expect(saved.isError).toBeFalsy();
    expect(structured(saved)).toMatchObject({ name: 'cyan-outlines', revision: 1, created: true });

    const seed = 'mcp-parity';
    const rolled = await call('roll', { name: 'cyan-outlines', seed, width: 256 });
    expect(rolled.isError).toBeFalsy();
    const png = rolled.content.find((block) => block.type === 'image');
    const expected = renderPng(renderSvg(generate(parseRecipe(recipe), seed)), { width: 256 });
    expect(png?.data).toBe(expected.toString('base64'));
  });

  it('rolls a placement preset and advertises skip/retry in the recipe schema', async () => {
    const { client, call } = await connect('modern');
    const { tools } = await client.listTools();
    const rollSchema = JSON.stringify(tools.find((tool) => tool.name === 'roll')?.inputSchema);
    expect(rollSchema).toContain('placement');
    expect(rollSchema).toContain('seed:layerN:placement');
    expect(rollSchema).toContain('skip');

    const presets = await listPresets(call);
    const preset = presets.find((p) => p.name === 'placement-skip-quadrant');
    expect(preset?.recipe.layers[0]?.designs.placement).toMatchObject({ action: 'skip' });
    const recipe = preset?.recipe;

    const valid = await call('validate_recipe', { recipe });
    expect(valid.isError).toBeFalsy();
    expect(structured(valid)).toMatchObject({
      ok: true,
      schemaVersion: 1,
      name: 'placement-skip-quadrant',
      warnings: []
    });

    const letterboxed = structuredClone(recipe) as RecipeJson;
    const [letterboxLayer] = letterboxed.layers;
    if (!letterboxLayer) throw new Error('placement-skip-quadrant has no layers');
    const widePng = new PNG({ width: 2, height: 1 });
    widePng.data.fill(255);
    letterboxLayer.designs.image = {
      source: {
        type: 'data-uri',
        uri: `data:image/png;base64,${PNG.sync.write(widePng).toString('base64')}`
      },
      fit: 'contain'
    };
    const warned = await call('validate_recipe', { recipe: letterboxed });
    expect(warned.isError).toBeFalsy();
    const { warnings } = structured<{ warnings: { path: (string | number)[]; message: string }[] }>(warned);
    expect(warnings).toHaveLength(1);
    expect(warnings[0]?.path).toEqual(['layers', 0, 'designs', 'image', 'fit']);
    expect(warnings[0]?.message).toContain('letterbox');
    expect(warnings[0]?.message).toContain('transparent');

    const seed = 'golden';
    const rolled = await call('roll', { recipe, seed, save: false, width: 320 });
    expect(rolled.isError).toBeFalsy();
    expect(structured<{ rolls: Roll[] }>(rolled).rolls[0]).toMatchObject({
      seed,
      items: 48,
      engineVersion: ENGINE_VERSION
    });
    const png = rolled.content.find((block) => block.type === 'image');
    const expected = renderPng(renderSvg(generate(parseRecipe(recipe), seed)), { width: 320 });
    expect(png?.data).toBe(expected.toString('base64'));

    const rejected = structuredClone(recipe) as RecipeJson;
    const [layer] = rejected.layers;
    if (!layer) throw new Error('placement-skip-quadrant has no layers');
    layer.designs.placement = {
      when: { match: { type: 'color', color: '#ffffff', tolerance: 0 } },
      action: 'retry'
    };
    const invalid = await call('validate_recipe', { recipe: rejected });
    expect(invalid.isError).toBe(true);
    expect(invalid.content[0]?.text).toContain('layers[0].designs.placement.action');
  });

  it('validates and rolls a pixel mosaic with CLI/MCP same-seed parity', async () => {
    const { call } = await connect('modern');
    const presets = await listPresets(call);
    const preset = presets.find((p) => p.name === 'poster-mosaic-grid');
    expect(preset).toBeTruthy();
    const recipe = preset?.recipe;
    expect(recipe?.layers[0]?.designs.fill).toEqual({ basis: 'pixel' });

    const valid = await call('validate_recipe', { recipe });
    expect(valid.isError).toBeFalsy();
    expect(structured(valid)).toMatchObject({ ok: true, schemaVersion: 1, name: 'poster-mosaic-grid' });

    const seed = 'mcp-parity';
    const rolled = await call('roll', { recipe, seed, width: 256 });
    expect(rolled.isError).toBeFalsy();
    const png = rolled.content.find((block) => block.type === 'image');
    const expected = renderPng(renderSvg(generate(parseRecipe(recipe), seed)), { width: 256 });
    expect(png?.data).toBe(expected.toString('base64'));
    expect(structured<{ rolls: Roll[] }>(rolled).rolls[0]).toMatchObject({
      engineVersion: ENGINE_VERSION,
      seed
    });
  });

  it('rolls the tessellate-grout preset to the same image as the CLI golden SVG', async () => {
    const { client, call } = await connect('modern');
    const { tools } = await client.listTools();
    const rollSchema = JSON.stringify(tools.find((tool) => tool.name === 'roll')?.inputSchema);
    expect(rollSchema).toContain('tessellate');
    expect(rollSchema).toContain('ignored under layout \\"tessellate\\"');

    const presets = await listPresets(call);
    const preset = presets.find((p) => p.name === 'tessellate-grout');
    expect(preset?.recipe.layers[0]?.designs.layout).toEqual({ style: 'tessellate', columns: 16 });
    const recipe = preset?.recipe;

    const valid = await call('validate_recipe', { recipe });
    expect(valid.isError).toBeFalsy();
    expect(structured(valid)).toMatchObject({ ok: true, schemaVersion: 1, name: 'tessellate-grout' });

    const rolled = await call('roll', { recipe, seed: 'golden', width: 1000 });
    expect(rolled.isError).toBeFalsy();
    expect(structured<{ rolls: Roll[] }>(rolled).rolls[0]).toMatchObject({
      seed: 'golden',
      items: 170,
      engineVersion: ENGINE_VERSION
    });
    const cliGoldenSvg = readFileSync(
      join(packageRoot, '..', 'triangle-core', 'test', '__goldens__', 'v1', 'tessellate-grout.svg'),
      'utf8'
    );
    const png = rolled.content.find((block) => block.type === 'image');
    expect(png?.data).toBe(renderPng(cliGoldenSvg, { width: 1000 }).toString('base64'));
  });

  it('rolls a stroke-width range to the same SVG as the CLI golden and advertises {min, max}', async () => {
    const { client, call } = await connect('modern');
    const { tools } = await client.listTools();
    const rollSchema = JSON.stringify(tools.find((tool) => tool.name === 'roll')?.inputSchema);
    expect(rollSchema).toContain('seed:layerN:line');
    expect(rollSchema).toContain('min');
    expect(rollSchema).toContain('max');

    const presets = await listPresets(call);
    const preset = presets.find((p) => p.name === 'stroke-width-range');
    expect(preset?.recipe.layers[0]?.designs.line).toEqual({
      width: { min: 0.5, max: 2 },
      format: 'percent',
      basis: 'canvas-width'
    });
    const recipe = preset?.recipe;

    const valid = await call('validate_recipe', { recipe });
    expect(valid.isError).toBeFalsy();
    expect(structured(valid)).toMatchObject({ ok: true, schemaVersion: 1, name: 'stroke-width-range' });

    const rolled = await call('roll', { recipe, seed: 'golden', width: 800 });
    expect(rolled.isError).toBeFalsy();
    expect(structured<{ rolls: Roll[] }>(rolled).rolls[0]).toMatchObject({
      seed: 'golden',
      items: 24,
      engineVersion: ENGINE_VERSION
    });
    const cliGoldenSvg = readFileSync(
      join(packageRoot, '..', 'triangle-core', 'test', '__goldens__', 'v1', 'stroke-width-range.svg'),
      'utf8'
    );
    const png = rolled.content.find((block) => block.type === 'image');
    expect(png?.data).toBe(renderPng(cliGoldenSvg, { width: 800 }).toString('base64'));

    const rejected = structuredClone(recipe) as RecipeJson;
    const [layer] = rejected.layers;
    if (!layer) throw new Error('stroke-width-range has no layers');
    layer.designs.line = { width: { min: 2, max: 0.5 }, format: 'percent', basis: 'canvas-width' };
    const invalid = await call('validate_recipe', { recipe: rejected });
    expect(invalid.isError).toBe(true);
    expect(invalid.content[0]?.text).toContain('layers[0].designs.line.width.max');
    expect(invalid.content[0]?.text).toContain('max must be >= min');
  });

  it('rolls a color range to the same SVG as the CLI golden and advertises the basis', async () => {
    const { client, call } = await connect('modern');
    const { tools } = await client.listTools();
    const rollSchema = JSON.stringify(tools.find((tool) => tool.name === 'roll')?.inputSchema);
    expect(rollSchema).toContain('OKLCH');
    expect(rollSchema).toContain('seed:layerN:fill');

    const presets = await listPresets(call);
    const preset = presets.find((p) => p.name === 'color-range');
    expect(preset?.recipe.layers[0]?.designs.fill).toEqual({
      basis: 'range',
      from: '#ff00aa',
      to: '#ff5500'
    });
    const recipe = preset?.recipe;

    const valid = await call('validate_recipe', { recipe });
    expect(valid.isError).toBeFalsy();
    expect(structured(valid)).toMatchObject({ ok: true, schemaVersion: 1, name: 'color-range' });

    const rolled = await call('roll', { recipe, seed: 'golden', width: 960 });
    expect(rolled.isError).toBeFalsy();
    expect(structured<{ rolls: Roll[] }>(rolled).rolls[0]).toMatchObject({
      seed: 'golden',
      items: 54,
      engineVersion: ENGINE_VERSION
    });
    const cliGoldenSvg = readFileSync(
      join(packageRoot, '..', 'triangle-core', 'test', '__goldens__', 'v1', 'color-range.svg'),
      'utf8'
    );
    const png = rolled.content.find((block) => block.type === 'image');
    expect(png?.data).toBe(renderPng(cliGoldenSvg, { width: 960 }).toString('base64'));

    const rejected = structuredClone(recipe) as RecipeJson;
    const [layer] = rejected.layers;
    if (!layer) throw new Error('color-range has no layers');
    layer.designs.fill = { basis: 'range', from: 'nope', to: '#ffffff' };
    const invalid = await call('validate_recipe', { recipe: rejected });
    expect(invalid.isError).toBe(true);
    expect(invalid.content[0]?.text).toContain('layers[0].designs.fill.from');
    expect(invalid.content[0]?.text).toContain('expected a #rrggbb color');
  });

  it('rolls match-stroke recipes to the same PNG as the CLI golden SVG', async () => {
    const { call } = await connect('modern');
    const presets = await listPresets(call);
    for (const name of ['match-stroke-range', 'match-stroke-defined', 'match-stroke-palette-random']) {
      const recipe = presets.find((preset) => preset.name === name)?.recipe;
      expect(recipe?.layers[0]?.designs.fill).toMatchObject({ basis: 'match-stroke' });
      const rolled = await call('roll', { recipe, seed: 'golden', save: false, width: 320 });
      expect(rolled.isError).toBeFalsy();
      expect(structured<{ rolls: Roll[] }>(rolled).rolls[0]).toMatchObject({
        seed: 'golden',
        items: 12,
        engineVersion: ENGINE_VERSION
      });
      const cliGoldenSvg = readFileSync(
        join(packageRoot, '..', 'triangle-core', 'test', '__goldens__', 'v1', `${name}.svg`),
        'utf8'
      );
      const png = rolled.content.find((block) => block.type === 'image');
      expect(png?.data).toBe(renderPng(cliGoldenSvg, { width: 320 }).toString('base64'));
      const again = renderPng(renderSvg(generate(parseRecipe(recipe), 'golden')), { width: 320 });
      expect(png?.data).toBe(again.toString('base64'));
    }
  });

  it('rejects a rotated tessellate recipe with the rotate path', async () => {
    const { call } = await connect('modern');
    const presets = await listPresets(call);
    const recipe = structuredClone(presets.find((p) => p.name === 'tessellate-grout')?.recipe) as RecipeJson;
    const [layer] = recipe.layers;
    if (!layer) throw new Error('tessellate-grout has no layers');
    layer.designs.rotate = { basis: 'random' };
    const rejected = await call('validate_recipe', { recipe });
    expect(rejected.isError).toBe(true);
    expect(rejected.content[0]?.text).toContain('layers[0].designs.rotate');
  });

  it('rolls a multi-layer recipe with the same PNG as the core engine', async () => {
    const { call } = await connect('modern');
    const presets = await listPresets(call);
    const preset = presets.find((p) => p.name === 'layered-stroke');
    expect(preset).toBeTruthy();
    const recipe = preset?.recipe;
    expect(recipe?.layers).toHaveLength(2);

    const seed = 'golden';
    const rolled = await call('roll', { recipe, seed, width: 256 });
    expect(rolled.isError).toBeFalsy();
    const png = rolled.content.find((block) => block.type === 'image');
    const expected = renderPng(renderSvg(generate(parseRecipe(recipe), seed)), { width: 256 });
    expect(png?.data).toBe(expected.toString('base64'));
    expect(structured<{ rolls: Roll[] }>(rolled).rolls[0]).toMatchObject({
      engineVersion: ENGINE_VERSION,
      seed
    });
  });

  it('rolls a framed offset-grids recipe with the same PNG as the core engine', async () => {
    const { call } = await connect('modern');
    const presets = await listPresets(call);
    const preset = presets.find((p) => p.name === 'offset-grids');
    expect(preset).toBeTruthy();
    const recipe = preset?.recipe;
    expect(recipe?.layers).toHaveLength(2);

    const seed = 'golden';
    const rolled = await call('roll', { recipe, seed, width: 256 });
    expect(rolled.isError).toBeFalsy();
    const png = rolled.content.find((block) => block.type === 'image');
    const expected = renderPng(renderSvg(generate(parseRecipe(recipe), seed)), { width: 256 });
    expect(png?.data).toBe(expected.toString('base64'));
    expect(structured<{ rolls: Roll[] }>(rolled).rolls[0]).toMatchObject({
      engineVersion: ENGINE_VERSION,
      seed,
      items: 624
    });
  });

  it('rolls a stored 1.0.0 revision by name on this engine', async () => {
    const { call, dbPath } = await connect('modern');
    const presets = await listPresets(call);
    const recipe = presets.find((p) => p.name === 'grid-minimal')?.recipe;
    expect((await call('save_recipe', { recipe, name: 'grid-minimal' })).isError).toBeFalsy();
    const sqlite = openRollsDb(dbPath);
    sqlite.prepare(`UPDATE recipe_revisions SET engine_version = '1.0.0'`).run();
    sqlite.close();
    const rolled = await call('roll', { name: 'grid-minimal', seed: 'golden', width: 200 });
    expect(rolled.isError).toBeFalsy();
    expect(structured<{ rolls: Roll[] }>(rolled).rolls[0]).toMatchObject({ engineVersion: '1.0.0' });
  });

  it('accepts structured-layout jitter on 2.6.0 and rejects it on an older pin', async () => {
    const { call, dbPath } = await connect('modern');
    const recipe = {
      schemaVersion: 1,
      name: 'structured-jitter',
      canvas: { width: 200, height: 200, background: '#101014' },
      layers: [
        {
          designs: {
            layout: { style: 'grid', rows: 3, columns: 4, jitter: 0.5 },
            size: { min: 4, max: 8, format: 'percent', basis: 'canvas-width' },
            palette: ['#ffffff'],
            fill: { basis: 'defined', color: '#ffffff' }
          }
        }
      ]
    };
    const validated = await call('validate_recipe', { recipe });
    expect(validated.isError).toBeFalsy();
    expect(structured<{ ok: boolean }>(validated).ok).toBe(true);

    const rolled = await call('roll', { recipe, seed: 'golden', width: 200, save: false });
    expect(rolled.isError).toBeFalsy();
    expect(structured<{ rolls: Roll[] }>(rolled).rolls[0]).toMatchObject({
      engineVersion: ENGINE_VERSION,
      items: 12
    });

    expect((await call('save_recipe', { recipe, name: 'structured-jitter' })).isError).toBeFalsy();
    const sqlite = openRollsDb(dbPath);
    sqlite.prepare(`UPDATE recipe_revisions SET engine_version = '2.5.0'`).run();
    sqlite.close();

    const rejected = await call('roll', { name: 'structured-jitter', seed: 'golden', width: 200 });
    expect(rejected.isError).toBe(true);
    expect(JSON.stringify(rejected.content)).toContain('requires engine 2.6.0');
  });

  it('get_roll_image resizes a 1.0.0-pinned roll from the frozen golden scene and rejects missing engines with isError', async () => {
    const { call, dbPath } = await connect('modern');
    const presets = await listPresets(call);
    const recipe = presets.find((p) => p.name === 'grid-minimal')?.recipe;
    const stored = await call('save_recipe', { recipe, name: 'grid-minimal' });
    expect(stored.isError).toBeFalsy();
    const saved = await call('roll', { name: 'grid-minimal', save: true, seed: 'golden', width: 200 });
    expect(saved.isError).toBeFalsy();
    const [roll] = structured<{ rolls: Roll[] }>(saved).rolls;
    if (!roll?.rollId) throw new Error('roll returned no rollId');
    expect(roll).toMatchObject({ engineVersion: ENGINE_VERSION });

    const original = await call('get_roll_image', { rollId: roll.rollId });
    const originalPng = original.content.find((block) => block.type === 'image') as Content;
    expect(pngWidth(originalPng)).toBe(400);

    setRollEngine(dbPath, roll.rollId, '1.0.0');
    // Same frozen 1.0.0 scene as packages/triangle-core/test/engine-compat.e2e.test.ts — not current generate().
    for (const { width, height } of [
      { width: 200, height: 250 },
      { width: 800, height: 1000 }
    ]) {
      const resized = await call('get_roll_image', { rollId: roll.rollId, width });
      expect(resized.isError).toBeFalsy();
      const resizedPng = resized.content.find((block) => block.type === 'image') as Content;
      expect(pngWidth(resizedPng)).toBe(width);
      expect(pngHeight(resizedPng)).toBe(height);
      const fromGolden = renderPng(renderSvg(goldenScene), { width });
      expect(resizedPng.data).toBe(fromGolden.toString('base64'));
    }
    expect(rollEngine(dbPath, roll.rollId)).toBe('1.0.0');

    setRollEngine(dbPath, roll.rollId, '1.0.1');
    const rejected = await call('get_roll_image', { rollId: roll.rollId, width: 800 });
    expect(rejected.isError).toBe(true);
    expect(rejected.content[0]?.text).toContain(roll.rollId);
    expect(rejected.content[0]?.text).toContain('1.0.1');
    expect(rejected.content[0]?.text).toContain(ENGINE_VERSION);
    expect(rejected.content[0]?.text).toContain('800');
    expect(rejected.content[0]?.text).toContain(MCP_RERENDER_RECOVERY_HINT);

    const omitted = await call('get_roll_image', { rollId: roll.rollId });
    expect(omitted.isError).toBeFalsy();
    expect(omitted.content.find((block) => block.type === 'image')?.data).toBe(originalPng.data);
    expect(structured<RollRow>(omitted).engineVersion).toBe('1.0.1');

    const sameWidth = await call('get_roll_image', { rollId: roll.rollId, width: 400 });
    expect(sameWidth.isError).toBeFalsy();
    expect(sameWidth.content.find((block) => block.type === 'image')?.data).toBe(originalPng.data);
    expect(rollEngine(dbPath, roll.rollId)).toBe('1.0.1');
  });

  it('legacy clients get the same missing-engine isError recovery', async () => {
    const { call, dbPath } = await connect('legacy');
    const presets = await listPresets(call);
    const recipe = presets.find((p) => p.name === 'grid-minimal')?.recipe;
    expect((await call('save_recipe', { recipe, name: 'grid-minimal' })).isError).toBeFalsy();
    const saved = await call('roll', { name: 'grid-minimal', save: true, seed: 'golden', width: 200 });
    expect(saved.isError).toBeFalsy();
    const [roll] = structured<{ rolls: Roll[] }>(saved).rolls;
    if (!roll?.rollId) throw new Error('roll returned no rollId');
    setRollEngine(dbPath, roll.rollId, '0.9.0');
    const rejected = await call('get_roll_image', { rollId: roll.rollId, width: 800 });
    expect(rejected.isError).toBe(true);
    expect(rejected.content[0]?.text).toContain(MCP_RERENDER_RECOVERY_HINT);
    const stored = await call('get_roll_image', { rollId: roll.rollId });
    expect(stored.isError).toBeFalsy();
    expect(pngWidth(stored.content.find((block) => block.type === 'image') as Content)).toBe(400);
  });

  it('upgrade_recipe and upgrade_roll create new pins and leave originals unchanged', async () => {
    const { call, dbPath } = await connect('modern');
    const presets = await listPresets(call);
    const recipe = presets.find((p) => p.name === 'grid-minimal')?.recipe;
    expect((await call('save_recipe', { recipe, name: 'grid-minimal' })).isError).toBeFalsy();
    const saved = await call('roll', { name: 'grid-minimal', save: true, seed: 'golden', width: 200 });
    const [roll] = structured<{ rolls: Roll[] }>(saved).rolls;
    if (!roll?.rollId) throw new Error('roll returned no rollId');
    const original = await call('get_roll_image', { rollId: roll.rollId });
    const originalPng = original.content.find((block) => block.type === 'image')?.data;

    const upgradedRecipe = await call('upgrade_recipe', { name: 'grid-minimal', engineVersion: '1.0.0' });
    expect(upgradedRecipe.isError).toBeFalsy();
    expect(structured(upgradedRecipe)).toMatchObject({
      originalRevision: 1,
      originalEngineVersion: ENGINE_VERSION,
      revision: 2,
      engineVersion: '1.0.0',
      created: true
    });
    const originalRecipe = await call('get_recipe', { name: 'grid-minimal', revision: 1 });
    expect(structured(originalRecipe)).toMatchObject({ revision: 1, engineVersion: ENGINE_VERSION });

    const upgradedRoll = await call('upgrade_roll', { rollId: roll.rollId, engineVersion: '1.0.0' });
    expect(upgradedRoll.isError).toBeFalsy();
    const upgraded = structured<{
      originalRollId: string;
      rollId: string;
      engineVersion: string;
      createdRevision: boolean;
      seed: string;
    }>(upgradedRoll);
    expect(upgraded.originalRollId).toBe(roll.rollId);
    expect(upgraded.rollId).not.toBe(roll.rollId);
    expect(upgraded).toMatchObject({
      engineVersion: '1.0.0',
      createdRevision: false,
      revision: 2,
      seed: 'golden',
      parentRollId: roll.rollId
    });
    expect(upgradedRoll.content.some((block) => block.type === 'image')).toBe(true);

    const stillOriginal = await call('get_roll_image', { rollId: roll.rollId });
    expect(stillOriginal.content.find((block) => block.type === 'image')?.data).toBe(originalPng);
    expect(rollEngine(dbPath, roll.rollId)).toBe(ENGINE_VERSION);

    const missing = await call('upgrade_recipe', { name: 'grid-minimal', engineVersion: '9.9.9' });
    expect(missing.isError).toBe(true);
    expect(missing.content[0]?.text).toContain('9.9.9');
    expect(missing.content[0]?.text).not.toContain('certified');
  });

  it('resolves recipe.base.rollId and locks like an inline base scene', async () => {
    const { call, dbPath } = await connect('modern');
    const presets = await listPresets(call);
    const recipe = structuredClone(presets.find((preset) => preset.name === 'green-field')?.recipe);
    if (!recipe) throw new Error('green-field preset is missing');

    const sourceSeed = 'base-source';
    const targetSeed = 'base-target';
    const saved = await call('roll', { recipe, seed: sourceSeed, width: 128 });
    expect(saved.isError).toBeFalsy();
    const [source] = structured<{ rolls: Roll[] }>(saved).rolls;
    if (!source?.rollId) throw new Error('source roll returned no rollId');

    const baseScene = generate(parseRecipe(recipe), sourceSeed);
    const inlineRecipe = {
      ...recipe,
      base: { scene: baseScene, lock: ['position'] }
    };
    const expected = renderPng(renderSvg(generate(parseRecipe(inlineRecipe), targetSeed)), { width: 256 });

    const fromRoll = await call('roll', {
      recipe: { ...recipe, base: { rollId: source.rollId, lock: ['position'] } },
      seed: targetSeed,
      save: false,
      width: 256
    });
    expect(fromRoll.isError).toBeFalsy();
    expect(fromRoll.content.find((block) => block.type === 'image')?.data).toBe(expected.toString('base64'));
    expect(structured<{ rolls: Roll[] }>(fromRoll).rolls[0]).toMatchObject({
      seed: targetSeed,
      engineVersion: ENGINE_VERSION
    });

    const both = await call('roll', {
      recipe: {
        ...recipe,
        base: { scene: baseScene, rollId: source.rollId, lock: ['position'] }
      },
      save: false,
      width: 64
    });
    expect(both.isError).toBe(true);
    expect(both.content[0]?.text).toContain('exactly one of');
    expect(both.content[0]?.text).toContain('scene');
    expect(both.content[0]?.text).toContain('rollId');

    const missing = await call('roll', {
      recipe: { ...recipe, base: { rollId: 'missing-roll', lock: ['position'] } },
      save: false,
      width: 64
    });
    expect(missing.isError).toBe(true);
    expect(missing.content[0]?.text).toContain('no roll with id "missing-roll"');

    const sqlite = openRollsDb(dbPath);
    try {
      sqlite.prepare('UPDATE rolls SET scene_json = NULL WHERE id = ?').run(source.rollId);
    } finally {
      sqlite.close();
    }
    const noScene = await call('roll', {
      recipe: { ...recipe, base: { rollId: source.rollId, lock: ['position'] } },
      save: false,
      width: 64
    });
    expect(noScene.isError).toBe(true);
    expect(noScene.content[0]?.text).toContain('has no stored scene');
    expect(noScene.content[0]?.text).toContain('2.2.0');
  });

  it('rejects a resolved base on a pre-2.2.0 pin', async () => {
    const { call } = await connect('modern');
    const presets = await listPresets(call);
    const recipe = structuredClone(presets.find((preset) => preset.name === 'green-field')?.recipe);
    if (!recipe) throw new Error('green-field preset is missing');

    const source = await call('roll', { recipe, seed: 'old-pin-base', width: 64 });
    const [sourceRoll] = structured<{ rolls: Roll[] }>(source).rolls;
    if (!sourceRoll?.rollId) throw new Error('source roll returned no rollId');

    const saved = await call('save_recipe', {
      name: 'pinned-from-roll',
      recipe: { ...recipe, base: { rollId: sourceRoll.rollId, lock: ['position'] } }
    });
    expect(saved.isError).toBeFalsy();
    const upgraded = await call('upgrade_recipe', {
      name: 'pinned-from-roll',
      engineVersion: '2.1.0'
    });
    expect(upgraded.isError).toBeFalsy();

    const rejected = await call('roll', {
      name: 'pinned-from-roll',
      seed: 'old-pin',
      save: false,
      width: 64
    });
    expect(rejected.isError).toBe(true);
    expect(rejected.content[0]?.text).toContain('engine 2.1.0 does not support base');
  });

  it('accepts recipe.base.rollId in sequence', async () => {
    const { call } = await connect('modern');
    const presets = await listPresets(call);
    const recipe = structuredClone(presets.find((preset) => preset.name === 'green-field')?.recipe);
    if (!recipe) throw new Error('green-field preset is missing');

    const sourceSeed = 'sequence-base-source';
    const saved = await call('roll', { recipe, seed: sourceSeed, width: 128 });
    const [source] = structured<{ rolls: Roll[] }>(saved).rolls;
    if (!source?.rollId) throw new Error('source roll returned no rollId');
    const sourceScene = generate(parseRecipe(recipe), sourceSeed);

    const frame = new PNG({ width: 2, height: 2 });
    frame.data.fill(255);
    const result = await call('sequence', {
      recipe: { ...recipe, base: { rollId: source.rollId, lock: ['position'] } },
      seed: 'sequence-base',
      engineVersion: ENGINE_VERSION,
      frames: [PNG.sync.write(frame, { deflateLevel: 9 }).toString('base64')],
      fps: 12,
      encode: 'none'
    });
    expect(result.isError).toBeFalsy();
    const image = result.content.find((block) => block.type === 'image');
    const expected = renderPng(
      renderSvg(
        generate(
          parseRecipe({ ...recipe, base: { scene: sourceScene, lock: ['position'] } }),
          'sequence-base',
          ENGINE_VERSION
        )
      )
    );
    expect(image?.data).toBe(expected.toString('base64'));
  });

  it('stores a child roll when parentRollId is set and save stays true', async () => {
    const { call } = await connect('modern');
    const presets = await listPresets(call);
    const recipe = presets.find((preset) => preset.name === 'grid-minimal')?.recipe;
    const saved = await call('roll', { recipe, save: true, seed: 'parent-seed', width: 128 });
    expect(saved.isError).toBeFalsy();
    const [parent] = structured<{ rolls: { rollId: string; parentRollId: string | null; recipe: string }[] }>(
      saved
    ).rolls;
    expect(parent?.parentRollId).toBeNull();
    expect(parent?.recipe).toMatch(/^untitled-[0-9a-f]{16}$/);
    if (!parent?.rollId) throw new Error('roll returned no rollId');

    const child = await call('roll', {
      name: parent.recipe,
      save: true,
      seed: 'child-seed',
      width: 128,
      parentRollId: parent.rollId
    });
    expect(child.isError).toBeFalsy();
    const [childRoll] = structured<{
      rolls: { rollId: string; parentRollId: string | null; seed: string }[];
    }>(child).rolls;
    expect(childRoll?.parentRollId).toBe(parent.rollId);
    expect(childRoll?.seed).toBe('child-seed');

    const listed = structured<{ rolls: { id: string; parentRollId: string | null }[] }>(
      await call('list_rolls', { name: parent.recipe })
    );
    expect(listed.rolls.find((roll) => roll.id === childRoll?.rollId)?.parentRollId).toBe(parent.rollId);
    expect(listed.rolls.find((roll) => roll.id === parent.rollId)?.parentRollId).toBeNull();

    const image = structured<{ id: string; parentRollId: string | null }>(
      await call('get_roll_image', { rollId: childRoll?.rollId })
    );
    expect(image.parentRollId).toBe(parent.rollId);

    const rejected = await call('roll', {
      name: parent.recipe,
      save: false,
      parentRollId: parent.rollId,
      width: 128
    });
    expect(rejected.isError).toBe(true);
    expect(rejected.content[0]?.text).toContain('parentRollId');
    expect(rejected.content[0]?.text).toContain('save');
  });

  it('returns recipe errors the model can act on', async () => {
    const { call } = await connect('modern');
    const presets = await listPresets(call);
    const recipe = presets[0]?.recipe;
    if (!recipe) throw new Error('no presets');
    const broken = structuredClone(recipe);
    const [layer] = broken.layers;
    if (layer) layer.designs.fill = { basis: 'defined' };

    const invalid = await call('validate_recipe', { recipe: broken });
    expect(invalid.isError).toBe(true);
    expect(invalid.content[0]?.text).toContain('layers[0].designs.fill.color');

    const overflow = structuredClone(recipe) as RecipeJson;
    const overflowLayer = overflow.layers[0];
    if (!overflowLayer) throw new Error('preset has no layer');
    overflow.layers = [
      { designs: { ...overflowLayer.designs, layout: { style: 'random', count: 150_000 } } },
      { designs: { ...overflowLayer.designs, layout: { style: 'random', count: 50_001 } } }
    ];
    const overBudget = await call('validate_recipe', { recipe: overflow });
    expect(overBudget.isError).toBe(true);
    expect(overBudget.content[0]?.text).toMatch(/layer 1/);
    expect(overBudget.content[0]?.text).toMatch(/200000/);

    const both = await call('roll', { recipe, name: 'green-field' });
    expect(both.isError).toBe(true);
    expect(both.content[0]?.text).toContain('exactly one of');

    const missing = await call('get_recipe', { name: 'nope' });
    expect(missing.content[0]?.text).toContain('no stored recipe');
  });

  it('renders an ephemeral same-seed sequence through the MCP handler', async () => {
    const { call } = await connect('modern');
    const solid = (rgba: readonly [number, number, number, number]) => {
      const png = new PNG({ width: 4, height: 4 });
      for (let index = 0; index < 16; index += 1) {
        const offset = index * 4;
        png.data[offset] = rgba[0];
        png.data[offset + 1] = rgba[1];
        png.data[offset + 2] = rgba[2];
        png.data[offset + 3] = rgba[3];
      }
      return PNG.sync.write(png, { deflateLevel: 9 }).toString('base64');
    };
    const recipe = {
      schemaVersion: 1,
      name: 'mcp-sequence-e2e',
      canvas: { width: 32, height: 32, background: '#101010' },
      layers: [
        {
          designs: {
            layout: { style: 'random', count: 3 },
            size: { min: 25, max: 25, format: 'percent', basis: 'canvas-width' },
            palette: ['#000000'],
            fill: { basis: 'pixel' },
            stroke: { basis: 'none' },
            rotate: { basis: 'defined', value: 0 },
            image: {
              source: { type: 'data-uri', uri: `data:image/png;base64,${solid([0, 0, 0, 255])}` },
              fit: 'fill'
            }
          }
        }
      ]
    };
    const frames = [solid([255, 0, 0, 255]), solid([0, 255, 0, 255])];
    const result = await call('sequence', {
      recipe,
      seed: 'mcp-sequence-e2e',
      engineVersion: ENGINE_VERSION,
      frames,
      fps: 12,
      encode: 'none'
    });
    expect(result.isError).toBeFalsy();
    const images = result.content.filter((block) => block.type === 'image');
    expect(images).toHaveLength(2);
    expect(images.every((block) => block.mimeType === 'image/png')).toBe(true);
    const body = structured<{
      encode: string;
      manifest: {
        seed: string;
        engineVersion: string;
        input: string;
        frameCount: number;
        frames: { sourceFrameHash: string }[];
      };
    }>(result);
    expect(body.encode).toBe('none');
    expect(body.manifest.seed).toBe('mcp-sequence-e2e');
    expect(body.manifest.engineVersion).toBe(ENGINE_VERSION);
    expect(body.manifest.input).toBe('inline');
    expect(body.manifest.frameCount).toBe(2);
    expect(body.manifest.frames).toHaveLength(2);

    const gif = await call('sequence', {
      recipe,
      seed: 'mcp-sequence-e2e',
      engineVersion: ENGINE_VERSION,
      frames,
      encode: 'gif'
    });
    expect(gif.isError).toBeFalsy();
    const gifImages = gif.content.filter((block) => block.type === 'image');
    expect(gifImages).toHaveLength(1);
    expect(gifImages[0]?.mimeType).toBe('image/gif');

    const retry = structuredClone(recipe) as RecipeJson;
    const layer = retry.layers[0];
    if (!layer) throw new Error('missing layer');
    layer.designs.placement = {
      when: { match: { type: 'color', color: '#ffffff', tolerance: 0.02 } },
      action: 'retry',
      maxAttempts: 2
    };
    const refused = await call('sequence', {
      recipe: retry,
      seed: 'x',
      engineVersion: ENGINE_VERSION,
      frames: [frames[0]]
    });
    expect(refused.isError).toBe(true);
    expect(refused.content[0]?.text).toContain('placement action "retry"');
  });

  it('pages list_recipes and list_rolls with opaque cursors', async () => {
    const { call } = await connect('modern');
    const recipe = {
      schemaVersion: 1,
      name: 'paged-recipes',
      canvas: { width: 64, height: 64, background: '#000000' },
      layers: [
        {
          designs: {
            layout: { style: 'random', count: 1 },
            size: { min: 20, max: 20, format: 'percent', basis: 'canvas-width' },
            palette: ['#ffffff'],
            fill: { basis: 'defined', color: '#ffffff' }
          }
        }
      ]
    };

    for (const name of ['page-a', 'page-b', 'page-c']) {
      const saved = await call('save_recipe', { recipe: { ...recipe, name }, name });
      expect(saved.isError).toBeFalsy();
    }

    const firstRecipes = await call('list_recipes', { limit: 2 });
    expect(firstRecipes.isError).toBeFalsy();
    const recipesPage = structured<{ recipes: { name: string }[]; nextCursor: string | null }>(firstRecipes);
    expect(recipesPage.recipes).toHaveLength(2);
    expect(recipesPage.nextCursor).toEqual(expect.any(String));

    const secondRecipes = await call('list_recipes', {
      limit: 2,
      cursor: recipesPage.nextCursor
    });
    const nextRecipesPage = structured<{ recipes: { name: string }[]; nextCursor: string | null }>(
      secondRecipes
    );
    expect(nextRecipesPage.recipes).toHaveLength(1);
    expect(nextRecipesPage.nextCursor).toBeNull();
    expect([...recipesPage.recipes, ...nextRecipesPage.recipes].map((row) => row.name).sort()).toEqual([
      'page-a',
      'page-b',
      'page-c'
    ]);

    for (const seed of ['page-roll-1', 'page-roll-2', 'page-roll-3']) {
      const rolled = await call('roll', { name: 'page-a', seed, save: true, width: 64 });
      expect(rolled.isError).toBeFalsy();
    }

    const firstRolls = await call('list_rolls', { name: 'page-a', limit: 2 });
    expect(firstRolls.isError).toBeFalsy();
    const rollsPage = structured<{ rolls: { id: string }[]; nextCursor: string | null }>(firstRolls);
    expect(rollsPage.rolls).toHaveLength(2);
    expect(rollsPage.nextCursor).toEqual(expect.any(String));

    const secondRolls = await call('list_rolls', {
      name: 'page-a',
      limit: 2,
      cursor: rollsPage.nextCursor
    });
    const nextRollsPage = structured<{ rolls: { id: string }[]; nextCursor: string | null }>(secondRolls);
    expect(nextRollsPage.rolls).toHaveLength(1);
    expect(nextRollsPage.nextCursor).toBeNull();
    expect(new Set([...rollsPage.rolls, ...nextRollsPage.rolls].map((row) => row.id)).size).toBe(3);
  });

  it('rejects invalid and tampered cursors as tool errors', async () => {
    const { call } = await connect('modern');
    const tampered = Buffer.from(JSON.stringify({ createdAt: 'not-a-time', id: '' })).toString('base64url');

    for (const cursor of ['not-a-cursor', tampered]) {
      const rolls = await call('list_rolls', { cursor });
      expect(rolls.isError).toBe(true);
      expect(rolls.content[0]?.text).toContain('invalid rolls cursor');

      const recipes = await call('list_recipes', { cursor });
      expect(recipes.isError).toBe(true);
      expect(recipes.content[0]?.text).toContain('invalid recipes cursor');
    }

    // A roll cursor is not a recipe cursor.
    const recipe = {
      schemaVersion: 1,
      name: 'cursor-source',
      canvas: { width: 64, height: 64, background: '#000000' },
      layers: [
        {
          designs: {
            layout: { style: 'random', count: 1 },
            size: { min: 20, max: 20, format: 'percent', basis: 'canvas-width' },
            palette: ['#ffffff'],
            fill: { basis: 'defined', color: '#ffffff' }
          }
        }
      ]
    };
    for (const seed of ['cursor-1', 'cursor-2']) {
      expect((await call('roll', { recipe, seed, width: 64 })).isError).toBeFalsy();
    }
    const rolls = structured<{ nextCursor: string | null }>(await call('list_rolls', { limit: 1 }));
    expect(rolls.nextCursor).toEqual(expect.any(String));
    const wrongKind = await call('list_recipes', { cursor: rolls.nextCursor });
    expect(wrongKind.isError).toBe(true);
    expect(wrongKind.content[0]?.text).toContain('invalid recipes cursor');
  });

  it('rejects a roll preview over the documented count × width budget', async () => {
    const { call } = await connect('modern');
    const presets = await listPresets(call);
    const recipe = presets.find((p) => p.name === 'green-field')?.recipe;

    const overBudget = await call('roll', { recipe, count: 8, width: 4096, save: false });
    expect(overBudget.isError).toBe(true);
    expect(overBudget.content[0]?.text).toContain(String(MCP_ROLL_PREVIEW_WIDTH_BUDGET));
    expect(overBudget.content[0]?.text).toContain('count × width');
    expect(overBudget.content[0]?.text).toContain('8 × 4096');
    expect(overBudget.content.some((block) => block.type === 'image')).toBe(false);

    const simple = {
      schemaVersion: 1,
      name: 'roll-budget',
      canvas: { width: 64, height: 64, background: '#000000' },
      layers: [
        {
          designs: {
            layout: { style: 'random', count: 10 },
            size: { min: 20, max: 20, format: 'percent', basis: 'canvas-width' },
            palette: ['#ffffff'],
            fill: { basis: 'defined', color: '#ffffff' },
            stroke: { basis: 'none' },
            line: { width: 0, format: 'pixel', basis: 'size' },
            rotate: { basis: 'defined', value: 0 }
          }
        }
      ]
    };
    const atLimit = await call('roll', { recipe: simple, count: 8, width: 1024, save: false });
    expect(atLimit.isError).toBeFalsy();
    expect(atLimit.content.filter((block) => block.type === 'image')).toHaveLength(8);
  });

  it('rejects tools/call arguments over maxToolInputElements', async () => {
    const { call } = await connect('modern');
    const over = await call('list_presets', {
      padding: Array.from({ length: MCP_MAX_TOOL_INPUT_ELEMENTS }, () => 0)
    });
    expect(over.isError).toBe(true);
    expect(over.content[0]?.text).toContain(
      `arguments contain more than the maximum of ${MCP_MAX_TOOL_INPUT_ELEMENTS} elements`
    );
  });

  it('rejects a sequence whose rendered output exceeds the documented byte budget', async () => {
    const { call } = await connect('modern');
    const solid = (() => {
      const png = new PNG({ width: 4, height: 4 });
      png.data.fill(255);
      return PNG.sync.write(png, { deflateLevel: 9 }).toString('base64');
    })();
    const recipe = {
      schemaVersion: 1,
      name: 'sequence-output-budget',
      canvas: { width: 1080, height: 1080, background: '#101010' },
      layers: [
        {
          designs: {
            layout: { style: 'random', count: 12_000 },
            size: { min: 0.5, max: 2, format: 'percent', basis: 'canvas-width' },
            palette: ['#ff0055', '#00ffaa', '#ffffff', '#3355ff'],
            fill: { basis: 'palette-random' },
            stroke: { basis: 'none' },
            line: { width: 0, format: 'pixel', basis: 'size' },
            rotate: { basis: 'random' }
          }
        }
      ]
    };

    const result = await call('sequence', {
      recipe,
      seed: 'sequence-output-budget',
      engineVersion: ENGINE_VERSION,
      frames: Array.from({ length: 8 }, () => solid),
      fps: 12,
      encode: 'none'
    });
    expect(result.isError).toBe(true);
    expect(result.content[0]?.text).toContain(String(HOSTED_SEQUENCE_OUTPUT_MAX_BYTES));
    expect(result.content[0]?.text).toContain('hosted budget');
    expect(result.content[0]?.text).toContain('gif');
    expect(result.content.some((block) => block.type === 'image')).toBe(false);
  });
});
