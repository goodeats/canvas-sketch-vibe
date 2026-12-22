import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { afterEach, describe, it } from 'vitest';
import { type App, createApp } from './app.js';

const envKeys = [
  'NODE_ENV',
  'GITHUB_CLIENT_ID',
  'GITHUB_CLIENT_SECRET',
  'ALLOWED_GITHUB_USER_ID',
  'SESSION_SECRET',
  'APP_ORIGIN',
  'COMMIT_SHA',
  'MCP_BEARER_TOKEN',
  'MCP_ALLOWED_ORIGINS',
  'ART_DB_PATH'
] as const;
const savedEnv = Object.fromEntries(envKeys.map((key) => [key, process.env[key]]));
const token = 'mcp-test-token';

let app: App | undefined;
let server: Server | undefined;
const clients: Client[] = [];

afterEach(async () => {
  await Promise.all(clients.splice(0).map((client) => client.close()));
  app?.closeStore();
  await app?.closeMcp();
  app = undefined;
  await new Promise<void>((resolve, reject) => {
    if (!server) {
      resolve();
      return;
    }
    server.close((error) => (error ? reject(error) : resolve()));
  });
  server = undefined;
  for (const key of envKeys) {
    if (savedEnv[key] === undefined) delete process.env[key];
    else process.env[key] = savedEnv[key];
  }
});

function setEnv(env: Partial<Record<(typeof envKeys)[number], string>>) {
  for (const key of envKeys) delete process.env[key];
  for (const key of envKeys) {
    const value = env[key];
    if (value !== undefined) process.env[key] = value;
  }
}

async function serve(env: Partial<Record<(typeof envKeys)[number], string>> = {}): Promise<string> {
  setEnv({
    MCP_BEARER_TOKEN: token,
    ART_DB_PATH: join(mkdtempSync(join(tmpdir(), 'triangle-mcp-http-')), 'art.sqlite'),
    ...env
  });
  const created = createApp();
  app = created;
  server = await new Promise<Server>((resolve) => {
    const listening = created.listen(0, () => resolve(listening));
  });
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

async function connect(base: string, bearer: string, era: 'modern' | 'legacy') {
  const client = new Client(
    { name: 'triangle-http-e2e', version: '1.0.0' },
    era === 'modern' ? { versionNegotiation: { mode: { pin: '2026-07-28' } } } : {}
  );
  await client.connect(
    new StreamableHTTPClientTransport(new URL(`${base}/mcp`), {
      authProvider: { token: async () => bearer }
    })
  );
  clients.push(client);
  return client;
}

describe('hosted Streamable HTTP MCP resources', () => {
  it('returns resource links from the request origin and serves them through resources/read', async () => {
    const base = await serve();
    const client = await connect(base, token, 'modern');
    const recipe = {
      schemaVersion: 1,
      name: 'http-resource-link',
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
    const rolled = await client.callTool({
      name: 'roll',
      arguments: { recipe, seed: 'http-resource-link', width: 64 }
    });
    assert.ok(!rolled.isError);
    const roll = (rolled.structuredContent as { rolls: { rollId: string }[] }).rolls[0];
    assert.ok(roll);
    const links = (
      rolled.content as unknown as { type: string; uri?: string; mimeType?: string; name?: string }[]
    ).filter((block) => block.type === 'resource_link');
    const png = links.find((block) => block.mimeType === 'image/png');
    const svg = links.find((block) => block.mimeType === 'image/svg+xml');
    assert.equal(png?.uri, `${base}/api/rolls/${roll.rollId}.png?download=1`);
    assert.equal(svg?.uri, `${base}/api/rolls/${roll.rollId}.svg?download=1`);
    assert.match(png?.name ?? '', /^traingles-/);

    const listed = await client.listResources();
    assert.ok(listed.resources.some((resource) => resource.uri === png?.uri));

    const pngRead = await client.readResource({ uri: png?.uri ?? '' });
    const pngContents = pngRead.contents[0] as { mimeType?: string; blob?: string };
    assert.equal(pngContents.mimeType, 'image/png');
    assert.ok(Buffer.from(pngContents.blob ?? '', 'base64').readUInt32BE(16) > 0);
    const svgRead = await client.readResource({ uri: svg?.uri ?? '' });
    assert.match((svgRead.contents[0] as { text?: string }).text ?? '', /<svg/);

    const { prompts } = await client.listPrompts();
    assert.ok(prompts.some((prompt) => prompt.name === 'make-art'));
  });

  it('returns only saved roll IDs and full-size PNG URLs when roll requests the URL format', async () => {
    const base = await serve();
    const client = await connect(base, token, 'modern');
    const recipe = {
      schemaVersion: 1,
      name: 'http-roll-url',
      canvas: { width: 64, height: 48, background: '#000000' },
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

    const rejected = await client.callTool({
      name: 'roll',
      arguments: { recipe, responseFormat: 'url', save: false }
    });
    assert.ok(rejected.isError);
    const error = rejected.content[0];
    assert.ok(error?.type === 'text');
    assert.match(error.text, /requires save=true/);
    const listed = await client.callTool({ name: 'list_recipes', arguments: {} });
    assert.deepEqual(listed.structuredContent, { recipes: [], nextCursor: null });

    const response = await client.callTool({
      name: 'roll',
      arguments: { recipe, responseFormat: 'url', count: 3, width: 4096 }
    });
    assert.ok(!response.isError);
    const { rolls } = response.structuredContent as { rolls: { rollId: string; url: string }[] };
    assert.equal(rolls.length, 3);
    assert.equal(new Set(rolls.map((roll) => roll.rollId)).size, 3);
    for (const roll of rolls) {
      assert.ok(roll.rollId);
      assert.deepEqual(roll, { rollId: roll.rollId, url: `${base}/api/rolls/${roll.rollId}.png` });
    }
    assert.deepEqual(response.content, [{ type: 'text', text: JSON.stringify({ rolls }) }]);

    const [first] = rolls;
    assert.ok(first);
    const image = await client.readResource({ uri: first.url });
    const png = image.contents[0] as { mimeType?: string; blob?: string };
    assert.equal(png.mimeType, 'image/png');
    assert.equal(Buffer.from(png.blob ?? '', 'base64').readUInt32BE(16), recipe.canvas.width);
  });
});
