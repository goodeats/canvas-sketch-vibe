import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { afterEach, describe, expect, it } from 'vitest';

const packageRoot = join(import.meta.dirname, '..');
const tsx = join(packageRoot, '..', '..', 'node_modules', '.bin', 'tsx');
const server = join(packageRoot, 'src', 'server.ts');

type Content = { type: string; text?: string; data?: string; mimeType?: string };
type ToolResult = { content: Content[]; structuredContent?: unknown; isError?: boolean };
type RecipeJson = { layers: { designs: Record<string, unknown> }[] };
type Preset = { name: string; recipe: RecipeJson };
type Roll = { seed: string; rollId: string; recipe?: string; revision?: number };
type RollRow = { id: string; starred: boolean };

const structured = <T>(result: ToolResult) => result.structuredContent as T;

const clients: Client[] = [];

async function connect(
  era: 'modern' | 'legacy',
  dbPath = join(mkdtempSync(join(tmpdir(), 'triangle-mcp-')), 'art.sqlite')
) {
  const client = new Client(
    { name: 'triangle-e2e', version: '1.0.0' },
    era === 'modern' ? { versionNegotiation: { mode: { pin: '2026-07-28' } } } : {}
  );
  await client.connect(
    new StdioClientTransport({
      command: tsx,
      args: [server],
      env: { ...process.env, ART_DB_PATH: dbPath } as Record<string, string>
    })
  );
  clients.push(client);
  const call = async (name: string, args: Record<string, unknown> = {}) =>
    (await client.callTool({ name, arguments: args })) as ToolResult;
  return { client, call };
}

const pngWidth = (block: Content) => Buffer.from(block.data ?? '', 'base64').readUInt32BE(16);

afterEach(async () => {
  await Promise.all(clients.splice(0).map((client) => client.close()));
});

describe('triangle MCP server over stdio', () => {
  it('speaks protocol 2026-07-28 and advertises the full recipe schema', async () => {
    const { client } = await connect('modern');
    expect(client.getProtocolEra()).toBe('modern');

    const { tools } = await client.listTools();
    expect(tools.map((tool) => tool.name)).toEqual([
      'list_presets',
      'validate_recipe',
      'roll',
      'save_recipe',
      'list_recipes',
      'get_recipe',
      'list_rolls',
      'star_roll',
      'get_roll_image'
    ]);
    const roll = tools.find((tool) => tool.name === 'roll');
    const properties = roll?.inputSchema.properties as Record<string, { properties: object }> | undefined;
    expect(Object.keys(properties?.recipe?.properties ?? {})).toEqual(
      expect.arrayContaining(['schemaVersion', 'canvas', 'layers'])
    );
    expect(roll?.annotations?.readOnlyHint).toBe(false);
  });

  it('still serves 2025-era clients (initialize handshake)', async () => {
    const { client, call } = await connect('legacy');
    expect(client.getProtocolEra()).toBe('legacy');
    const { presets } = structured<{ presets: Preset[] }>(await call('list_presets'));
    expect(presets.map((preset) => preset.name)).toContain('green-field');
  });

  it('rolls a preset into PNGs the model can see, with fresh seeds', async () => {
    const { call } = await connect('modern');
    const { presets } = structured<{ presets: Preset[] }>(await call('list_presets'));
    const preset = presets.find((p) => p.name === 'green-field');
    const result = await call('roll', { recipe: preset?.recipe, count: 2, width: 256 });
    expect(result.isError).toBeFalsy();
    const images = result.content.filter((block) => block.type === 'image');
    expect(images).toHaveLength(2);
    expect(images.map(pngWidth)).toEqual([256, 256]);
    const { rolls } = structured<{ rolls: Roll[] }>(result);
    expect(new Set(rolls.map((roll) => roll.seed)).size).toBe(2);
    expect(rolls[0]).not.toHaveProperty('rollId');
    expect(structured<{ recipes: unknown[] }>(await call('list_recipes')).recipes).toEqual([]);
  });

  it('saves rolls, stars them, and re-renders a stored roll from its seed', async () => {
    const { call } = await connect('modern');
    const { presets } = structured<{ presets: Preset[] }>(await call('list_presets'));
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

  it('returns recipe errors the model can act on', async () => {
    const { call } = await connect('modern');
    const { presets } = structured<{ presets: Preset[] }>(await call('list_presets'));
    const recipe = presets[0]?.recipe;
    if (!recipe) throw new Error('no presets');
    const broken = structuredClone(recipe);
    const [layer] = broken.layers;
    if (layer) layer.designs.fill = { basis: 'defined' };

    const invalid = await call('validate_recipe', { recipe: broken });
    expect(invalid.isError).toBe(true);
    expect(invalid.content[0]?.text).toContain('layers[0].designs.fill.color');

    const both = await call('roll', { recipe, name: 'green-field' });
    expect(both.isError).toBe(true);
    expect(both.content[0]?.text).toContain('exactly one of');

    const missing = await call('get_recipe', { name: 'nope' });
    expect(missing.content[0]?.text).toContain('no stored recipe');
  });
});
