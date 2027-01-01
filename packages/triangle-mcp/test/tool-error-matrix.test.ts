/**
 * Per-tool success / isError matrix for the stdio MCP path (PAT-86).
 * Hosted Streamable HTTP coverage lives in `server/mcp-route.test.ts`
 * (`tool success/isError matrix over createMcpHandler`).
 * Docs mirror: `docs/web/mcp.md` § Tool errors.
 */
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ENGINE_VERSION } from '@canvas-sketch-vibe/triangle-core';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { afterEach, describe, expect, it } from 'vitest';

const packageRoot = join(import.meta.dirname, '..');
const tsx = join(packageRoot, '..', '..', 'node_modules', '.bin', 'tsx');
const server = join(packageRoot, 'src', 'server.ts');

type Content = { type: string; text?: string };
type ToolResult = { content: Content[]; structuredContent?: unknown; isError?: boolean };

/** 1×1 PNG — enough for a hosted/stdio `sequence` frame. */
const TINY_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

const tinyRecipe = (name: string) => ({
  schemaVersion: 1,
  name,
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
});

/** Fails `parseRecipe` → `RecipeError` → remapped `invalid recipe:` → `isError: true`. */
const invalidRecipe = { schemaVersion: 1, layers: [] };

const TOOL_NAMES = [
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
] as const;

const clients: Client[] = [];

async function connect(dbPath = join(mkdtempSync(join(tmpdir(), 'triangle-mcp-matrix-')), 'art.sqlite')) {
  const client = new Client(
    { name: 'triangle-matrix', version: '1.0.0' },
    { versionNegotiation: { mode: { pin: '2026-07-28' } } }
  );
  const env = { ...process.env, ART_DB_PATH: dbPath } as Record<string, string>;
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
  return { client, call };
}

afterEach(async () => {
  await Promise.all(clients.splice(0).map((client) => client.close()));
});

function textOf(result: ToolResult): string {
  return result.content.find((block) => block.type === 'text')?.text ?? '';
}

describe('stdio MCP tool success/isError matrix', () => {
  it('lists every tool and sets openWorldHint explicitly', async () => {
    const { client } = await connect();
    const { tools } = await client.listTools();
    expect(tools.map((tool) => tool.name)).toEqual([...TOOL_NAMES]);
    for (const tool of tools) {
      expect(tool.annotations?.openWorldHint, tool.name).toBe(
        tool.name === 'submit_feedback' ||
          tool.name === 'sequence' ||
          tool.name === 'retile_gif' ||
          tool.name === 'draft_recipe' ||
          tool.name === 'tweak_recipe'
      );
    }
  });

  it('covers success and isError for each tool (RecipeError → isError)', async () => {
    const { call } = await connect();
    const recipe = tinyRecipe('matrix-stdio');

    const batch = await call('run_batch', {
      name: 'sample',
      base: recipe,
      mode: 'grid',
      seeds: { mode: 'fixed', seed: 'a' },
      axes: [{ path: 'canvas.width', values: [128] }]
    });
    expect(JSON.parse(textOf(batch))).toMatchObject({ count: 1 });
    expect((await call('run_batch', { mode: 'grid' })).isError).toBe(true);
    expect(JSON.parse(textOf(await call('list_batches')))).toMatchObject([{ total: 1 }]);
    expect((await call('list_batches', { limit: 21 })).isError).toBe(true);

    // list_presets — success only (no application failure path).
    const presets = await call('list_presets');
    expect(presets.isError).toBeFalsy();
    expect(
      (presets.structuredContent as { presets: { name: string }[] }).presets.some(
        (preset) => preset.name === 'green-field'
      )
    ).toBe(true);

    // validate_recipe
    const valid = await call('validate_recipe', { recipe });
    expect(valid.isError).toBeFalsy();
    expect(valid.structuredContent).toMatchObject({ ok: true, name: 'matrix-stdio' });
    const invalid = await call('validate_recipe', { recipe: invalidRecipe });
    expect(invalid.isError).toBe(true);
    expect(textOf(invalid)).toMatch(/invalid recipe/);

    // roll
    const rolled = await call('roll', { recipe, seed: 'matrix', width: 64, save: true });
    expect(rolled.isError).toBeFalsy();
    const rollId = (rolled.structuredContent as { rolls: { rollId: string }[] }).rolls[0]?.rollId;
    expect(rollId).toEqual(expect.any(String));
    const rollBad = await call('roll', { recipe: invalidRecipe, save: false, width: 64 });
    expect(rollBad.isError).toBe(true);
    expect(textOf(rollBad)).toMatch(/invalid recipe/);

    // sequence
    const sequenced = await call('sequence', {
      recipe,
      seed: 'matrix-seq',
      engineVersion: ENGINE_VERSION,
      frames: [TINY_PNG_BASE64]
    });
    expect(sequenced.isError).toBeFalsy();
    const sequenceBad = await call('sequence', {
      recipe: invalidRecipe,
      seed: 'x',
      engineVersion: ENGINE_VERSION,
      frames: [TINY_PNG_BASE64]
    });
    expect(sequenceBad.isError).toBe(true);
    expect(textOf(sequenceBad)).toMatch(/invalid recipe/);

    // retile_gif — needs a tiny animated GIF as an https URL or uploadId; missing both is isError.
    const retileBad = await call('retile_gif', {
      recipe,
      seed: 'matrix-retile',
      engineVersion: ENGINE_VERSION
    });
    expect(retileBad.isError).toBe(true);
    expect(textOf(retileBad)).toMatch(/url|uploadId/);
    const retileRecipeBad = await call('retile_gif', {
      recipe: invalidRecipe,
      seed: 'x',
      engineVersion: ENGINE_VERSION,
      url: 'https://example.com/x.gif'
    });
    expect(retileRecipeBad.isError).toBe(true);
    expect(textOf(retileRecipeBad)).toMatch(/invalid recipe|GIF|fetch|url|upload/i);

    // save_recipe
    const saved = await call('save_recipe', { recipe: tinyRecipe('matrix-saved') });
    expect(saved.isError).toBeFalsy();
    expect(saved.structuredContent).toMatchObject({ name: 'matrix-saved', created: true });
    const saveBad = await call('save_recipe', { recipe: invalidRecipe, name: 'nope' });
    expect(saveBad.isError).toBe(true);
    expect(textOf(saveBad)).toMatch(/invalid recipe/);

    // list_recipes
    const recipes = await call('list_recipes', { limit: 5 });
    expect(recipes.isError).toBeFalsy();
    expect((recipes.structuredContent as { recipes: unknown[] }).recipes.length).toBeGreaterThan(0);
    const recipesBad = await call('list_recipes', { cursor: 'not-a-cursor' });
    expect(recipesBad.isError).toBe(true);
    expect(textOf(recipesBad)).toMatch(/invalid recipes cursor/);

    // get_recipe
    const got = await call('get_recipe', { name: 'matrix-saved' });
    expect(got.isError).toBeFalsy();
    expect(got.structuredContent).toMatchObject({ name: 'matrix-saved' });
    const getBad = await call('get_recipe', { name: 'no-such-recipe' });
    expect(getBad.isError).toBe(true);
    expect(textOf(getBad)).toMatch(/no stored recipe/);

    // list_rolls
    const rolls = await call('list_rolls', { limit: 5 });
    expect(rolls.isError).toBeFalsy();
    expect((rolls.structuredContent as { rolls: unknown[] }).rolls.length).toBeGreaterThan(0);
    const rollsBad = await call('list_rolls', { cursor: 'not-a-cursor' });
    expect(rollsBad.isError).toBe(true);
    expect(textOf(rollsBad)).toMatch(/invalid rolls cursor/);

    // star_roll
    const starred = await call('star_roll', { rollId, starred: true });
    expect(starred.isError).toBeFalsy();
    expect(starred.structuredContent).toMatchObject({ id: rollId, starred: true });
    const starBad = await call('star_roll', { rollId: 'missing-roll', starred: true });
    expect(starBad.isError).toBe(true);
    expect(textOf(starBad)).toMatch(/no roll with id/);

    // get_roll_image
    const image = await call('get_roll_image', { rollId });
    expect(image.isError).toBeFalsy();
    expect(image.content.some((block) => block.type === 'image')).toBe(true);
    const imageBad = await call('get_roll_image', { rollId: 'missing-roll' });
    expect(imageBad.isError).toBe(true);
    expect(textOf(imageBad)).toMatch(/no roll with id/);

    // upgrade_recipe
    const upgradedRecipe = await call('upgrade_recipe', {
      name: 'matrix-saved',
      engineVersion: ENGINE_VERSION
    });
    expect(upgradedRecipe.isError).toBeFalsy();
    const upgradeRecipeBad = await call('upgrade_recipe', { name: 'no-such-recipe' });
    expect(upgradeRecipeBad.isError).toBe(true);
    expect(textOf(upgradeRecipeBad)).toMatch(/no stored recipe/);

    // upgrade_roll
    const upgradedRoll = await call('upgrade_roll', { rollId, engineVersion: ENGINE_VERSION });
    expect(upgradedRoll.isError).toBeFalsy();
    const upgradeRollBad = await call('upgrade_roll', { rollId: 'missing-roll' });
    expect(upgradeRollBad.isError).toBe(true);
    expect(textOf(upgradeRollBad)).toMatch(/no roll with id/);

    // list_palettes — success only (empty library is valid).
    const style = { name: 'matrix-style', surface: [{ type: 'grain' }] };
    expect((await call('save_style', style)).isError).toBeFalsy();
    expect((await call('save_style', style)).isError).toBe(true);
    expect((await call('save_style', { ...style, overwrite: true })).isError).toBeFalsy();
    expect((await call('list_styles')).structuredContent).toMatchObject({ styles: [{ name: style.name }] });
    expect((await call('get_style', { name: style.name })).structuredContent).toMatchObject(style);
    expect((await call('get_style', { name: 'missing' })).isError).toBe(true);
    expect(
      (await call('apply_style', { name: style.name, recipe: 'matrix-saved' })).structuredContent
    ).toMatchObject({ mode: 'copy' });
    expect((await call('apply_style', { name: style.name, recipe: 'missing' })).isError).toBe(true);
    const palettes = await call('list_palettes');
    expect(palettes.isError).toBeFalsy();
    expect(Array.isArray((palettes.structuredContent as { palettes: unknown[] }).palettes)).toBe(true);

    // save_palette / get_palette / rename_palette / apply_palette / delete_palette
    const savedPalette = await call('save_palette', {
      name: 'matrix-palette',
      colors: ['#ff0000', '#00ff00']
    });
    expect(savedPalette.isError).toBeFalsy();
    expect(savedPalette.structuredContent).toMatchObject({
      created: true,
      palette: { name: 'matrix-palette', kind: 'palette' }
    });
    const savePaletteBad = await call('save_palette', { name: 'bad', colors: [] });
    expect(savePaletteBad.isError).toBe(true);

    const gotPalette = await call('get_palette', { name: 'matrix-palette' });
    expect(gotPalette.isError).toBeFalsy();
    const getPaletteBad = await call('get_palette', { name: 'no-such-palette' });
    expect(getPaletteBad.isError).toBe(true);
    expect(textOf(getPaletteBad)).toMatch(/no palette/);

    const renamedPalette = await call('rename_palette', {
      name: 'matrix-palette',
      newName: 'matrix-palette-renamed'
    });
    expect(renamedPalette.isError).toBeFalsy();
    expect(renamedPalette.structuredContent).toMatchObject({ name: 'matrix-palette-renamed' });
    const renamePaletteBad = await call('rename_palette', { name: 'missing', newName: 'x' });
    expect(renamePaletteBad.isError).toBe(true);

    const applied = await call('apply_palette', {
      name: 'matrix-palette-renamed',
      recipe: 'matrix-saved',
      layerIndex: 0,
      mode: 'copy'
    });
    expect(applied.isError).toBeFalsy();
    expect(applied.structuredContent).toMatchObject({ mode: 'copy', recipe: 'matrix-saved' });
    const applyBad = await call('apply_palette', {
      name: 'matrix-palette-renamed',
      recipe: 'no-such-recipe',
      layerIndex: 0
    });
    expect(applyBad.isError).toBe(true);
    expect(textOf(applyBad)).toMatch(/no stored recipe/);

    const deletedPalette = await call('delete_palette', { name: 'matrix-palette-renamed' });
    expect(deletedPalette.isError).toBeFalsy();
    const deletePaletteBad = await call('delete_palette', { name: 'no-such-palette' });
    expect(deletePaletteBad.isError).toBe(true);
  });
});
