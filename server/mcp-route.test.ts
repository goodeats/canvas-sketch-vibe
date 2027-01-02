import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import http, { type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ENGINE_VERSION } from '@canvas-sketch-vibe/triangle-core';
import {
  MCP_HTTP_MAX_REQUEST_BODY_BYTES,
  MCP_MAX_TOOL_INPUT_ELEMENTS
} from '@canvas-sketch-vibe/triangle-mcp';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { afterEach, describe, it, vi } from 'vitest';
import { type App, createApp } from './app.js';
import { personalTokens } from './personal-tokens.js';

/** 1×1 PNG; enough for a hosted `sequence` frame without pulling `pngjs` into server tests. */
const TINY_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

function sseJsonRpcResult(sse: string): {
  result?: { isError?: boolean; content?: { type?: string; text?: string; mimeType?: string }[] };
  error?: { code: number; message: string };
} {
  const data = sse
    .split('\n')
    .filter((line) => line.startsWith('data: '))
    .map((line) => line.slice('data: '.length))
    .join('');
  return JSON.parse(data) as {
    result?: { isError?: boolean; content?: { type?: string; text?: string; mimeType?: string }[] };
    error?: { code: number; message: string };
  };
}

const githubEnv = {
  GITHUB_CLIENT_ID: 'test-client-id',
  GITHUB_CLIENT_SECRET: 'test-client-secret',
  ALLOWED_GITHUB_USER_ID: '3760184',
  SESSION_SECRET: 'test-session-secret'
};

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
const challenge =
  'Bearer resource_metadata="https://staging.traingles.com/.well-known/oauth-protected-resource/mcp"';
const token = 'mcp-test-token';
const tools = [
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
];

let app: App | undefined;
let server: Server | undefined;
const clients: Client[] = [];

afterEach(async () => {
  vi.useRealTimers();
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
    APP_ORIGIN: 'https://staging.traingles.com',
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

const mcpPost = (base: string, init: RequestInit = {}) =>
  fetch(`${base}/mcp`, {
    method: 'POST',
    ...init,
    headers: {
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
      ...init.headers
    }
  });

function isIgnorableEarlyClose(error: Error): boolean {
  const code = (error as NodeJS.ErrnoException).code;
  return code === 'EPIPE' || code === 'ECONNRESET';
}

type McpHttpResult = { status: number; json: unknown; continued: boolean };

function mcpHttpResult(
  base: string,
  headers: http.OutgoingHttpHeaders,
  write?: (req: http.ClientRequest, isDone: () => boolean) => void
): Promise<McpHttpResult> {
  const url = new URL(`${base}/mcp`);
  return new Promise((resolve, reject) => {
    let settled = false;
    let sawResponse = false;
    let continued = false;

    const fail = (error: Error) => {
      if (settled) return;
      settled = true;
      reject(error);
    };

    const req = http.request(
      {
        hostname: url.hostname,
        port: url.port,
        path: '/mcp',
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          accept: 'application/json, text/event-stream',
          connection: 'close',
          ...headers
        }
      },
      (res) => {
        sawResponse = true;
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => {
          chunks.push(chunk);
        });
        res.on('end', () => {
          if (settled) return;
          req.destroy();
          try {
            const json: unknown = JSON.parse(Buffer.concat(chunks).toString('utf8'));
            settled = true;
            resolve({ status: res.statusCode ?? 0, json, continued });
          } catch (error) {
            fail(error instanceof Error ? error : new Error(String(error)));
          }
        });
        res.on('error', fail);
      }
    );

    req.on('continue', () => {
      continued = true;
    });
    req.on('error', (error) => {
      // Write-side EPIPE/ECONNRESET can still fire if the client is mid-write when
      // the server answers 413. Ignore those; other errors before any response fail.
      if (isIgnorableEarlyClose(error)) return;
      fail(error);
    });
    req.on('close', () => {
      if (settled || sawResponse) return;
      setImmediate(() => {
        if (!settled && !sawResponse) {
          fail(new Error('connection closed before the 413 response arrived'));
        }
      });
    });

    if (write) write(req, () => settled || sawResponse);
    else req.flushHeaders();
  });
}

/**
 * PAT-271: declare an oversized Content-Length with Expect: 100-continue and do not
 * write a body. The server must 413 from the header (no 100 Continue), so the result
 * does not depend on loopback socket buffer size.
 */
function mcpPostOversizedDeclaredLength(
  base: string,
  extraHeaders: Record<string, string>
): Promise<McpHttpResult> {
  return mcpHttpResult(base, {
    'content-length': MCP_HTTP_MAX_REQUEST_BODY_BYTES + 1,
    expect: '100-continue',
    ...extraHeaders
  });
}

/**
 * Linux-reproducible cousin of the macOS EPIPE race: declare an oversized
 * Content-Length and trickle body bytes (tiny chunks + optional SO_SNDBUF).
 * Drain + header 413 must still deliver the response while the client is writing.
 */
function mcpPostOversizedSlowWriter(
  base: string,
  extraHeaders: Record<string, string>
): Promise<McpHttpResult> {
  const declaredLength = MCP_HTTP_MAX_REQUEST_BODY_BYTES + 1;
  const chunk = Buffer.alloc(256, 0x41);
  return mcpHttpResult(
    base,
    {
      'content-length': declaredLength,
      ...extraHeaders
    },
    (req, isDone) => {
      req.on('socket', (socket) => {
        socket.setNoDelay(true);
        const handle = (socket as { _handle?: { setSendBufferSize?: (size: number) => unknown } })._handle;
        handle?.setSendBufferSize?.(256);
      });
      let written = 0;
      const writeChunk = () => {
        if (isDone() || req.destroyed) return;
        if (written >= declaredLength) {
          req.end();
          return;
        }
        const n = Math.min(chunk.length, declaredLength - written);
        req.write(chunk.subarray(0, n));
        written += n;
        // Give the client time to read the 413 before another write can trigger EPIPE.
        setTimeout(writeChunk, 5);
      };
      writeChunk();
    }
  );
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

describe('hosted Streamable HTTP MCP', () => {
  it('keeps style writes out of read-only grants', async () => {
    const base = await serve(githubEnv);
    assert.ok(app?.authConfig);
    const grants = personalTokens(`${process.env.ART_DB_PATH}.mcp.sqlite`, app.authConfig);
    const grant = grants.issue({ name: 'reader', scopes: ['read'], expiresAt: Date.now() + 3600000 });
    grants.close();
    assert.ok(grant);
    const client = await connect(base, grant.token, 'modern');
    const names = (await client.listTools()).tools.map((tool) => tool.name);
    assert.ok(names.includes('list_styles') && names.includes('get_style'));
    assert.ok(!names.includes('apply_style') && !names.includes('save_style'));
  });
  it('speaks protocol 2026-07-28: initialize, tools/list, and a tool call', async () => {
    const base = await serve();
    const client = await connect(base, token, 'modern');
    assert.equal(client.getProtocolEra(), 'modern');

    const listed = await client.listTools();
    assert.deepEqual(
      listed.tools.map((tool) => tool.name),
      tools
    );

    const feedback = listed.tools.find((tool) => tool.name === 'submit_feedback');
    assert.deepEqual(feedback?.annotations, {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: true
    });
    assert.ok(feedback?.inputSchema.required?.includes('problem'));
    const denied = await client.callTool({
      name: 'submit_feedback',
      arguments: { summary: 'Missing preview', goal: 'Inspect', problem: 'Missing image', tool: 'roll' }
    });
    assert.equal(denied.isError, true);
    assert.match(JSON.stringify(denied.content), /filing unavailable/);
    const result = await client.callTool({ name: 'list_presets', arguments: {} });
    assert.ok(!result.isError);
    const structured = result.structuredContent as { presets: { name: string }[] };
    assert.ok(structured.presets.some((preset) => preset.name === 'green-field'));
  });

  it('rejects a request body over 4 MiB with 413 before sequence runs', async () => {
    const base = await serve();
    const recipe = {
      schemaVersion: 1,
      name: 'http-body-cap',
      canvas: { width: 32, height: 32, background: '#000000' },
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
    const call = (frame: string) =>
      JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'tools/call',
        params: {
          name: 'sequence',
          arguments: { recipe, seed: 'http-body-cap', engineVersion: '2.1.0', frames: [frame] }
        }
      });
    const auth = { authorization: `Bearer ${token}` };

    // Headers-only: declare more than 4 MiB with Expect: 100-continue and never write a body.
    // PAT-269 still wrote 4 MiB and raced the 413 against EPIPE on macOS loopback.
    const rejected = await mcpPostOversizedDeclaredLength(base, auth);
    assert.equal(rejected.continued, false, 'server must 413 without 100 Continue');
    assert.equal(rejected.status, 413);
    const rpc = rejected.json as { error: { code: number; message: string } };
    assert.equal(rpc.error.code, -32000);
    assert.match(
      rpc.error.message,
      new RegExp(`Request body must not exceed ${MCP_HTTP_MAX_REQUEST_BODY_BYTES} bytes`)
    );

    const unauth = await mcpPostOversizedDeclaredLength(base, {});
    assert.equal(unauth.status, 401);
    assert.equal(unauth.continued, false);

    // The same call under the cap reaches the tool and fails on the frame, proving the request
    // shape is valid and only the body size kept sequence from running.
    const small = call('AAAAAAAAAAAAAAAA');
    assert.ok(Buffer.byteLength(small) < MCP_HTTP_MAX_REQUEST_BODY_BYTES);
    const reached = await mcpPost(base, { body: small, headers: auth });
    assert.equal(reached.status, 200);
    const result = sseJsonRpcResult(await reached.text());
    assert.equal(result.result?.isError, true);
    assert.match(result.result?.content?.[0]?.text ?? '', /must be PNG or JPEG/);
  });

  it('returns 413 while an oversized body is still being written into a tiny send buffer', async () => {
    const base = await serve();
    const auth = { authorization: `Bearer ${token}` };
    const rejected = await mcpPostOversizedSlowWriter(base, auth);
    assert.equal(rejected.status, 413);
    const rpc = rejected.json as { error: { code: number; message: string } };
    assert.equal(rpc.error.code, -32000);
    assert.match(
      rpc.error.message,
      new RegExp(`Request body must not exceed ${MCP_HTTP_MAX_REQUEST_BODY_BYTES} bytes`)
    );

    const ping = await mcpPost(base, {
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'ping' }),
      headers: auth
    });
    assert.notEqual(ping.status, 500);
  }, 15_000);

  it('renders sequence when the request body is just under the configured 4 MiB cap', async () => {
    const base = await serve();
    const client = await connect(base, token, 'modern');
    const recipe = {
      schemaVersion: 1,
      name: 'http-body-at-limit',
      canvas: { width: 32, height: 32, background: '#101010' },
      layers: [
        {
          designs: {
            layout: { style: 'random', count: 1 },
            size: { min: 40, max: 40, format: 'percent', basis: 'canvas-width' },
            palette: ['#000000'],
            fill: { basis: 'pixel' },
            stroke: { basis: 'none' },
            rotate: { basis: 'defined', value: 0 },
            image: {
              source: { type: 'data-uri', uri: `data:image/png;base64,${TINY_PNG_BASE64}` },
              fit: 'fill'
            }
          }
        }
      ]
    };
    const buildBody = (seed: string) =>
      JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'tools/call',
        params: {
          name: 'sequence',
          arguments: {
            recipe,
            seed,
            engineVersion: ENGINE_VERSION,
            frames: [TINY_PNG_BASE64]
          }
        }
      });
    const emptySeedBody = buildBody('');
    const pad = MCP_HTTP_MAX_REQUEST_BODY_BYTES - Buffer.byteLength(emptySeedBody) - 16;
    assert.ok(pad > 1024, `expected room to pad under the body cap, got ${pad}`);
    const atLimit = buildBody('x'.repeat(pad));
    const atLimitBytes = Buffer.byteLength(atLimit);
    assert.ok(atLimitBytes < MCP_HTTP_MAX_REQUEST_BODY_BYTES);
    assert.ok(MCP_HTTP_MAX_REQUEST_BODY_BYTES - atLimitBytes < 64);

    const response = await mcpPost(base, {
      body: atLimit,
      headers: { authorization: `Bearer ${token}` }
    });
    assert.equal(response.status, 200);
    const rpc = sseJsonRpcResult(await response.text());
    assert.equal(rpc.result?.isError, undefined);
    assert.ok(rpc.result?.content?.some((block) => block.type === 'image' && block.mimeType === 'image/png'));

    // Cross-check the same recipe through the client path (short seed) so a transport-only
    // success is not the only evidence sequence works under the configured cap.
    const short = await client.callTool({
      name: 'sequence',
      arguments: {
        recipe,
        seed: 'http-body-at-limit',
        engineVersion: ENGINE_VERSION,
        frames: [TINY_PNG_BASE64]
      }
    });
    assert.ok(!short.isError);
  });

  it('rejects tools/call arguments over maxToolInputElements with a clear error', async () => {
    const base = await serve();
    const client = await connect(base, token, 'modern');
    // Element check runs before schema validation: one object key + N array items.
    const over = await client.callTool({
      name: 'list_presets',
      arguments: {
        padding: Array.from({ length: MCP_MAX_TOOL_INPUT_ELEMENTS }, () => 0)
      }
    });
    assert.equal(over.isError, true);
    assert.match(
      (over.content as { text?: string }[])[0]?.text ?? '',
      new RegExp(`arguments contain more than the maximum of ${MCP_MAX_TOOL_INPUT_ELEMENTS} elements`)
    );

    const ok = await client.callTool({ name: 'list_presets', arguments: {} });
    assert.ok(!ok.isError);
  });

  it('pages list_recipes over HTTP with the same opaque cursor contract', async () => {
    const base = await serve();
    const client = await connect(base, token, 'modern');
    const recipe = {
      schemaVersion: 1,
      name: 'http-page-a',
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
    for (const name of ['http-page-a', 'http-page-b']) {
      const saved = await client.callTool({
        name: 'save_recipe',
        arguments: { recipe: { ...recipe, name }, name }
      });
      assert.ok(!saved.isError);
    }

    const first = await client.callTool({ name: 'list_recipes', arguments: { limit: 1 } });
    const firstPage = first.structuredContent as {
      recipes: { name: string }[];
      nextCursor: string | null;
    };
    assert.equal(firstPage.recipes.length, 1);
    assert.equal(typeof firstPage.nextCursor, 'string');

    const second = await client.callTool({
      name: 'list_recipes',
      arguments: { limit: 1, cursor: firstPage.nextCursor }
    });
    const secondPage = second.structuredContent as {
      recipes: { name: string }[];
      nextCursor: string | null;
    };
    assert.equal(secondPage.recipes.length, 1);
    assert.equal(secondPage.nextCursor, null);
    assert.deepEqual([firstPage.recipes[0]?.name, secondPage.recipes[0]?.name].sort(), [
      'http-page-a',
      'http-page-b'
    ]);

    for (const seed of ['http-roll-a', 'http-roll-b']) {
      const rolled = await client.callTool({
        name: 'roll',
        arguments: { name: 'http-page-a', seed, save: true, width: 64 }
      });
      assert.ok(!rolled.isError);
    }

    const firstRolls = await client.callTool({ name: 'list_rolls', arguments: { limit: 1 } });
    const firstRollsPage = firstRolls.structuredContent as {
      rolls: { id: string }[];
      nextCursor: string | null;
    };
    assert.equal(firstRollsPage.rolls.length, 1);
    assert.equal(typeof firstRollsPage.nextCursor, 'string');

    const secondRolls = await client.callTool({
      name: 'list_rolls',
      arguments: { limit: 1, cursor: firstRollsPage.nextCursor }
    });
    const secondRollsPage = secondRolls.structuredContent as {
      rolls: { id: string }[];
      nextCursor: string | null;
    };
    assert.equal(secondRollsPage.rolls.length, 1);
    assert.equal(secondRollsPage.nextCursor, null);
    assert.notEqual(firstRollsPage.rolls[0]?.id, secondRollsPage.rolls[0]?.id);

    const invalid = await client.callTool({
      name: 'list_recipes',
      arguments: { cursor: 'nope' }
    });
    assert.equal(invalid.isError, true);
    assert.match((invalid.content[0] as { text: string }).text, /invalid recipes cursor/);
  });

  it('uses the smaller remote roll preview width by default', async () => {
    const base = await serve();
    const client = await connect(base, token, 'modern');
    const result = await client.callTool({
      name: 'roll',
      arguments: {
        recipe: {
          schemaVersion: 1,
          name: 'http-preview-width',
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
        },
        save: false
      }
    });
    assert.ok(!result.isError);
    const image = result.content.find((block) => block.type === 'image') as { data: string } | undefined;
    assert.ok(image);
    assert.equal(Buffer.from(image.data, 'base64').readUInt32BE(16), 384);
  });

  function freezeTime() {
    vi.useFakeTimers({ toFake: ['Date'] });
  }
  async function limited(response: Response) {
    assert.equal(response.status, 429);
    assert.equal(response.headers.get('retry-after'), '60');
    assert.deepEqual(await response.json(), { error: 'too_many_requests' });
  }

  it('limits token and revoke independently before parsing and resets both', async () => {
    const base = await serve(githubEnv);
    freezeTime();
    const post = (path: string, i: number) =>
      fetch(base + path, {
        method: 'POST',
        headers: { 'x-forwarded-for': `192.0.2.${i}`, 'fly-client-ip': `192.0.2.${i}` }
      });
    for (const path of ['/oauth/token', '/oauth/revoke']) {
      for (let i = 0; i < 30; i++) assert.equal((await post(path, i)).status, 400);
      await limited(await post(path, 31));
    }
    vi.setSystemTime(Date.now() + 60000);
    for (const path of ['/oauth/token', '/oauth/revoke']) assert.equal((await post(path, 32)).status, 400);
  });

  it('blocks batch and image POSTs before downstream work and admits them after reset', async () => {
    const base = await serve();
    freezeTime();
    for (const path of ['/api/batches', '/api/generation/images']) {
      let calls = 0;
      app?.post(path, (_req, res) => {
        calls++;
        res.sendStatus(201);
      });
      const post = () => fetch(base + path, { method: 'POST', headers: { origin: base } });
      for (let i = 0; i < 10; i++) assert.equal((await post()).status, 201);
      await limited(await post());
      assert.equal(calls, 10);
      vi.setSystemTime(Date.now() + 60000);
      assert.equal((await post()).status, 201);
    }
  });

  it('separates MCP bearer and IP limits and preserves personal grants', async () => {
    const base = await serve(githubEnv);
    assert.ok(app?.authConfig);
    const grants = personalTokens(`${process.env.ART_DB_PATH}.mcp.sqlite`, app.authConfig);
    const grant = grants.issue({ name: 'reader', scopes: ['read'], expiresAt: Date.now() + 3600000 });
    grants.close();
    assert.ok(grant);
    app.set('trust proxy', true);
    freezeTime();
    const ping = async (key: string, ip = 1) => {
      const response = await mcpPost(base, {
        headers: { authorization: `Bearer ${key}`, 'fly-client-ip': `192.0.2.${ip}` },
        body: JSON.stringify({ jsonrpc: '2.0', method: 'ping', id: 1 })
      });
      assert.equal(response.status, 200);
      assert.deepEqual(sseJsonRpcResult(await response.text()).result, {});
    };
    const reject = (key: string, ip: number) =>
      mcpPost(base, { headers: { authorization: `Bearer ${key}`, 'fly-client-ip': `192.0.2.${ip}` } }).then(
        limited
      );
    for (let i = 0; i < 120; i++) await ping(grant.token);
    await reject(grant.token, 2);
    for (let i = 0; i < 120; i++) await ping(token);
    const extra = personalTokens(`${process.env.ART_DB_PATH}.mcp.sqlite`, app.authConfig);
    const other = extra.issue({ name: 'other', scopes: ['read'], expiresAt: Date.now() + 3600000 });
    extra.close();
    assert.ok(other);
    await reject(other.token, 1);
    await ping(other.token, 2);
    vi.setSystemTime(Date.now() + 60000);
    await ping(grant.token);
  }, 20000);

  it('reports a structured run_batch retry without storing a rejected batch', async () => {
    const client = await connect(await serve(), token, 'modern');
    freezeTime();
    const run = () =>
      client.callTool({
        name: 'run_batch',
        arguments: {
          name: 'sample',
          base: tinyRecipe('sample'),
          mode: 'grid',
          seeds: { mode: 'fixed', seed: 'a' },
          axes: [{ path: 'canvas.width', values: [128] }]
        }
      });
    for (let i = 0; i < 10; i++) assert.ok(!(await run()).isError);
    const rejected = await run();
    assert.equal(rejected.isError, true);
    assert.deepEqual(rejected.structuredContent, { status: 429, error: 'too_many_requests', retryAfter: 60 });
    const list = await client.callTool({ name: 'list_batches', arguments: { limit: 20 } });
    assert.ok(Array.isArray(list.content));
    assert.ok(list.content[0].type === 'text');
    assert.equal(JSON.parse(list.content[0].text).length, 10);
    vi.setSystemTime(Date.now() + 60000);
    assert.ok(!(await run()).isError);
  });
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

  it('limits private retile URLs to the owner and honors share revocation', async () => {
    const base = await serve(githubEnv);
    const client = await connect(base, token, 'modern');
    for (const visibility of ['private', 'public']) {
      const upload = await fetch(`${base}/api/mcp/uploads`, {
        method: 'POST',
        headers: { authorization: `Bearer ${token}`, 'content-type': 'image/gif' },
        body: Buffer.from('R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==', 'base64')
      });
      const result = await client.callTool({
        name: 'retile_gif',
        arguments: {
          uploadId: ((await upload.json()) as { uploadId: string }).uploadId,
          recipe: tinyRecipe('access'),
          seed: 'test',
          engineVersion: ENGINE_VERSION,
          ...(visibility === 'public' ? { visibility } : {})
        }
      });
      assert.ok(!result.isError, JSON.stringify(result.content));
      const { rollId, rollUrl, pngUrl, gifUrl } = result.structuredContent as Record<string, string>;
      const read = (url: string) => {
        const parsed = new URL(url);
        return fetch(`${base}${parsed.pathname}${parsed.search}`, { redirect: 'manual' });
      };
      const unsignedGif = `${base}${new URL(gifUrl).pathname}`;
      if (visibility === 'private') {
        assert.equal((await read(rollUrl)).status, 303);
        assert.equal((await read(pngUrl)).status, 401);
        assert.equal((await fetch(unsignedGif, { redirect: 'manual' })).status, 401);
        assert.match(gifUrl, /[?&]sig=/);
        assert.equal((await read(gifUrl)).status, 200);
        const expired = new URL(gifUrl);
        expired.searchParams.set('exp', '1');
        assert.equal(
          (await fetch(`${base}${expired.pathname}${expired.search}`, { redirect: 'manual' })).status,
          401
        );
      } else {
        assert.equal((await read(gifUrl)).status, 200);
        assert.ok(app?.store.shares.revoke(rollId));
        assert.equal((await read(gifUrl)).status, 401);
      }
    }
  });

  it('stores a grid in one compact text response and exposes only ids and diffs on request', async () => {
    const client = await connect(await serve(), token, 'modern');
    const spec = {
      name: 'grid',
      base: tinyRecipe('grid'),
      mode: 'grid',
      seeds: { mode: 'fixed', seed: 'one' },
      axes: ['canvas.width', 'canvas.height'].map((path) => ({ path, values: [128, 192, 256] }))
    };
    const call = (name: string, args: Record<string, unknown> = {}) =>
      client.callTool({ name, arguments: args });
    for (const args of [
      { ...spec, axes: [] },
      { ...spec, max: 8 }
    ]) {
      const bad = await call('run_batch', args);
      assert.equal(bad.isError, true);
      assert.ok(JSON.stringify(bad.content).length < 600);
    }
    const read = (response: Awaited<ReturnType<typeof call>>) => {
      assert.ok(!response.isError, JSON.stringify(response.content));
      assert.deepEqual(
        response.content.map((block) => block.type),
        ['text']
      );
      const block = response.content[0];
      assert.ok(block?.type === 'text');
      return JSON.parse(block.text);
    };
    assert.deepEqual(read(await call('list_batches')), []);
    const response = await call('run_batch', spec);
    assert.ok(Buffer.byteLength(JSON.stringify(response)) < 600);
    const { batchId, reviewUrl } = read(response);
    assert.ok(reviewUrl.endsWith(`/batches/${batchId}`));
    assert.deepEqual(read(response), {
      batchId,
      reviewUrl,
      name: 'grid',
      count: 9,
      skipped: 0,
      skippedSample: []
    });
    assert.deepEqual(read(await call('list_batches')), [
      { batchId, reviewUrl, name: 'grid', total: 9, unreviewed: 9, kept: 0, rejected: 0 }
    ]);
    assert.deepEqual(read(await call('list_rolls')).rolls, []);
    const { rolls } = read(await call('list_rolls', { batchId }));
    assert.equal(rolls.length, 9);
    for (const row of rolls) {
      assert.deepEqual(Object.keys(row).sort(), ['id', 'paramDiff']);
      assert.equal(row.paramDiff.length, 2);
    }
  });

  it('tool success/isError matrix over createMcpHandler (RecipeError → isError)', async () => {
    // Mirrors packages/triangle-mcp/test/tool-error-matrix.test.ts and docs/web/mcp.md § Tool errors.
    const base = await serve();
    const client = await connect(base, token, 'modern');
    const textOf = (result: { content: unknown; isError?: boolean }) => {
      const block = (result.content as { type?: string; text?: string }[]).find(
        (entry) => entry.type === 'text'
      );
      return block?.text ?? '';
    };
    const invalidRecipe = { schemaVersion: 1, layers: [] };
    const recipe = tinyRecipe('matrix-http');

    const listed = await client.listTools();
    assert.deepEqual(
      listed.tools.map((tool) => tool.name),
      tools
    );
    for (const tool of listed.tools) {
      assert.equal(
        tool.annotations?.openWorldHint,
        tool.name === 'submit_feedback' ||
          tool.name === 'sequence' ||
          tool.name === 'retile_gif' ||
          tool.name === 'draft_recipe' ||
          tool.name === 'tweak_recipe',
        `${tool.name} openWorldHint`
      );
    }

    const presets = await client.callTool({ name: 'list_presets', arguments: {} });
    assert.ok(!presets.isError);

    const valid = await client.callTool({ name: 'validate_recipe', arguments: { recipe } });
    assert.ok(!valid.isError);
    const invalid = await client.callTool({
      name: 'validate_recipe',
      arguments: { recipe: invalidRecipe }
    });
    assert.equal(invalid.isError, true);
    assert.match(textOf(invalid), /invalid recipe/);

    const rolled = await client.callTool({
      name: 'roll',
      arguments: { recipe, seed: 'matrix-http', width: 64, save: true }
    });
    assert.ok(!rolled.isError);
    const rollId = (rolled.structuredContent as { rolls: { rollId: string }[] }).rolls[0]?.rollId;
    assert.ok(rollId);
    const rollBad = await client.callTool({
      name: 'roll',
      arguments: { recipe: invalidRecipe, save: false, width: 64 }
    });
    assert.equal(rollBad.isError, true);
    assert.match(textOf(rollBad), /invalid recipe/);

    const sequenced = await client.callTool({
      name: 'sequence',
      arguments: {
        recipe,
        seed: 'matrix-http-seq',
        engineVersion: ENGINE_VERSION,
        frames: [TINY_PNG_BASE64]
      }
    });
    assert.ok(!sequenced.isError);
    const sequenceBad = await client.callTool({
      name: 'sequence',
      arguments: {
        recipe: invalidRecipe,
        seed: 'x',
        engineVersion: ENGINE_VERSION,
        frames: [TINY_PNG_BASE64]
      }
    });
    assert.equal(sequenceBad.isError, true);
    assert.match(textOf(sequenceBad), /invalid recipe/);

    const retileBad = await client.callTool({
      name: 'retile_gif',
      arguments: {
        recipe,
        seed: 'matrix-http-retile',
        engineVersion: ENGINE_VERSION
      }
    });
    assert.equal(retileBad.isError, true);
    assert.match(textOf(retileBad), /url|uploadId/);

    const saved = await client.callTool({
      name: 'save_recipe',
      arguments: { recipe: tinyRecipe('matrix-http-saved') }
    });
    assert.ok(!saved.isError);
    const saveBad = await client.callTool({
      name: 'save_recipe',
      arguments: { recipe: invalidRecipe, name: 'nope' }
    });
    assert.equal(saveBad.isError, true);
    assert.match(textOf(saveBad), /invalid recipe/);

    const recipes = await client.callTool({ name: 'list_recipes', arguments: { limit: 5 } });
    assert.ok(!recipes.isError);
    const recipesBad = await client.callTool({
      name: 'list_recipes',
      arguments: { cursor: 'not-a-cursor' }
    });
    assert.equal(recipesBad.isError, true);
    assert.match(textOf(recipesBad), /invalid recipes cursor/);

    const got = await client.callTool({ name: 'get_recipe', arguments: { name: 'matrix-http-saved' } });
    assert.ok(!got.isError);
    const getBad = await client.callTool({ name: 'get_recipe', arguments: { name: 'no-such-recipe' } });
    assert.equal(getBad.isError, true);
    assert.match(textOf(getBad), /no stored recipe/);

    const rolls = await client.callTool({ name: 'list_rolls', arguments: { limit: 5 } });
    assert.ok(!rolls.isError);
    const rollsBad = await client.callTool({
      name: 'list_rolls',
      arguments: { cursor: 'not-a-cursor' }
    });
    assert.equal(rollsBad.isError, true);
    assert.match(textOf(rollsBad), /invalid rolls cursor/);

    const starred = await client.callTool({
      name: 'star_roll',
      arguments: { rollId, starred: true }
    });
    assert.ok(!starred.isError);
    const starBad = await client.callTool({
      name: 'star_roll',
      arguments: { rollId: 'missing-roll', starred: true }
    });
    assert.equal(starBad.isError, true);
    assert.match(textOf(starBad), /no roll with id/);

    const image = await client.callTool({ name: 'get_roll_image', arguments: { rollId } });
    assert.ok(!image.isError);
    const imageBad = await client.callTool({
      name: 'get_roll_image',
      arguments: { rollId: 'missing-roll' }
    });
    assert.equal(imageBad.isError, true);
    assert.match(textOf(imageBad), /no roll with id/);

    const upgradedRecipe = await client.callTool({
      name: 'upgrade_recipe',
      arguments: { name: 'matrix-http-saved', engineVersion: ENGINE_VERSION }
    });
    assert.ok(!upgradedRecipe.isError);
    const upgradeRecipeBad = await client.callTool({
      name: 'upgrade_recipe',
      arguments: { name: 'no-such-recipe' }
    });
    assert.equal(upgradeRecipeBad.isError, true);
    assert.match(textOf(upgradeRecipeBad), /no stored recipe/);

    const upgradedRoll = await client.callTool({
      name: 'upgrade_roll',
      arguments: { rollId, engineVersion: ENGINE_VERSION }
    });
    assert.ok(!upgradedRoll.isError);
    const upgradeRollBad = await client.callTool({
      name: 'upgrade_roll',
      arguments: { rollId: 'missing-roll' }
    });
    assert.equal(upgradeRollBad.isError, true);
    assert.match(textOf(upgradeRollBad), /no roll with id/);

    const palettes = await client.callTool({ name: 'list_palettes', arguments: {} });
    assert.ok(!palettes.isError);
    const savedPalette = await client.callTool({
      name: 'save_palette',
      arguments: { name: 'matrix-http-palette', colors: ['#ff0000'] }
    });
    assert.ok(!savedPalette.isError);
    const getPaletteBad = await client.callTool({
      name: 'get_palette',
      arguments: { name: 'no-such-palette' }
    });
    assert.equal(getPaletteBad.isError, true);
    assert.match(textOf(getPaletteBad), /no palette/);
    const renamedPalette = await client.callTool({
      name: 'rename_palette',
      arguments: { name: 'matrix-http-palette', newName: 'matrix-http-palette-2' }
    });
    assert.ok(!renamedPalette.isError);
    const applied = await client.callTool({
      name: 'apply_palette',
      arguments: {
        name: 'matrix-http-palette-2',
        recipe: 'matrix-http-saved',
        layerIndex: 0,
        mode: 'copy'
      }
    });
    assert.ok(!applied.isError);
    const applyBad = await client.callTool({
      name: 'apply_palette',
      arguments: { name: 'matrix-http-palette-2', recipe: 'missing', layerIndex: 0 }
    });
    assert.equal(applyBad.isError, true);
    const deletedPalette = await client.callTool({
      name: 'delete_palette',
      arguments: { name: 'matrix-http-palette-2' }
    });
    assert.ok(!deletedPalette.isError);
    const deletePaletteBad = await client.callTool({
      name: 'delete_palette',
      arguments: { name: 'no-such-palette' }
    });
    assert.equal(deletePaletteBad.isError, true);
  });

  it('still serves 2025-era clients (initialize handshake) over HTTP', async () => {
    const base = await serve();
    const client = await connect(base, token, 'legacy');
    assert.equal(client.getProtocolEra(), 'legacy');
    const result = await client.callTool({ name: 'list_presets', arguments: {} });
    const structured = result.structuredContent as { presets: { name: string }[] };
    assert.ok(structured.presets.some((preset) => preset.name === 'green-field'));
  });

  it('returns 401 with WWW-Authenticate: Bearer when the token is missing or wrong', async () => {
    const base = await serve();
    const body = JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'ping' });

    const missing = await mcpPost(base, { body });
    assert.equal(missing.status, 401);
    assert.equal(missing.headers.get('www-authenticate'), challenge);
    assert.deepEqual(await missing.json(), { error: 'Unauthorized' });

    const wrong = await mcpPost(base, {
      body,
      headers: { authorization: 'Bearer not-the-token' }
    });
    assert.equal(wrong.status, 401);
    assert.equal(wrong.headers.get('www-authenticate'), challenge);

    const junk = await mcpPost(base, {
      body,
      headers: { authorization: `Bearer ${token} extra` }
    });
    assert.equal(junk.status, 401);
    assert.equal(junk.headers.get('www-authenticate'), challenge);

    const lower = await mcpPost(base, {
      body,
      headers: { authorization: `bearer ${token}` }
    });
    assert.notEqual(lower.status, 401);
  });

  it('fails closed with 503 when MCP_BEARER_TOKEN is unset, without crashing createApp', async () => {
    setEnv({
      NODE_ENV: 'production',
      ...githubEnv,
      ART_DB_PATH: join(mkdtempSync(join(tmpdir(), 'triangle-mcp-http-')), 'art.sqlite')
    });
    const created = createApp();
    assert.ok(created);
    created.closeStore();
    await created.closeMcp();

    const base = await serve({ MCP_BEARER_TOKEN: undefined });
    const response = await mcpPost(base, {
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'ping' }),
      headers: { authorization: `Bearer ${token}` }
    });
    assert.equal(response.status, 503);
    assert.equal(response.headers.get('www-authenticate'), 'Bearer');
    assert.deepEqual(await response.json(), { error: 'MCP is not configured' });
  });

  it('returns 403 when Origin is not an exact allowed origin (scheme+host+port)', async () => {
    const base = await serve({ MCP_ALLOWED_ORIGINS: 'https://cursor.com' });
    const body = JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'ping' });
    const auth = { authorization: `Bearer ${token}` };
    const url = new URL(base);

    const evil = await mcpPost(base, { body, headers: { ...auth, origin: 'https://evil.example' } });
    assert.equal(evil.status, 403);

    const allowed = await mcpPost(base, { body, headers: { ...auth, origin: 'https://cursor.com' } });
    assert.notEqual(allowed.status, 403);

    const allowlistHttp = await mcpPost(base, {
      body,
      headers: { ...auth, origin: 'http://cursor.com' }
    });
    assert.equal(allowlistHttp.status, 403);

    const allowlistPort = await mcpPost(base, {
      body,
      headers: { ...auth, origin: 'https://cursor.com:8443' }
    });
    assert.equal(allowlistPort.status, 403);

    const sameOrigin = await mcpPost(base, {
      body,
      headers: { ...auth, origin: base }
    });
    assert.notEqual(sameOrigin.status, 403);

    const schemeMismatch = await mcpPost(base, {
      body,
      headers: { ...auth, origin: `https://${url.host}` }
    });
    assert.equal(schemeMismatch.status, 403);

    const portMismatch = await mcpPost(base, {
      body,
      headers: { ...auth, origin: `http://${url.hostname}:9` }
    });
    assert.equal(portMismatch.status, 403);

    const noOrigin = await mcpPost(base, { body, headers: auth });
    assert.notEqual(noOrigin.status, 403);
  });

  it('authenticates before reading the body so malformed JSON is 401 unless Bearer is valid', async () => {
    const base = await serve();
    const malformed = '{not json';

    const unauth = await mcpPost(base, { body: malformed });
    assert.equal(unauth.status, 401);
    assert.equal(unauth.headers.get('www-authenticate'), challenge);
    assert.deepEqual(await unauth.json(), { error: 'Unauthorized' });

    const authed = await mcpPost(base, {
      body: malformed,
      headers: { authorization: `Bearer ${token}` }
    });
    assert.equal(authed.status, 400);
    const rpc = (await authed.json()) as { error: { code: number; message: string } };
    assert.equal(rpc.error.code, -32700);
    assert.match(rpc.error.message, /parse error/i);
  });

  it('aborts in-flight MCP work when the client disconnects and keeps serving', async () => {
    const base = await serve();
    const url = new URL(`${base}/mcp`);

    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('disconnect hung')), 2000);
      const done = () => {
        clearTimeout(timer);
        resolve();
      };
      const req = http.request(
        {
          hostname: url.hostname,
          port: url.port,
          path: '/mcp',
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            authorization: `Bearer ${token}`,
            'content-length': 1_000_000
          }
        },
        done
      );
      req.on('error', done);
      req.on('close', done);
      req.write('{"jsonrpc":"2.0","id":1,"method":"ping"}');
      req.flushHeaders();
      setImmediate(() => req.destroy());
    });

    const started = Date.now();
    const health = await fetch(`${base}/healthz`);
    assert.equal(health.status, 200);
    const ping = await mcpPost(base, {
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'ping' }),
      headers: { authorization: `Bearer ${token}` }
    });
    assert.notEqual(ping.status, 500);
    assert.ok(Date.now() - started < 2000);
  });

  it('does not let the browser auth gate intercept /mcp', async () => {
    const base = await serve(githubEnv);

    const getPage = await fetch(`${base}/mcp`, {
      redirect: 'manual',
      headers: { accept: 'text/html' }
    });
    assert.equal(getPage.status, 405);
    assert.equal(getPage.headers.get('allow'), 'POST');
    assert.equal(getPage.headers.get('location'), null);

    const deleted = await fetch(`${base}/mcp`, { method: 'DELETE', redirect: 'manual' });
    assert.equal(deleted.status, 405);

    const unauth = await mcpPost(base, {
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'ping' }),
      headers: { accept: 'text/html' }
    });
    assert.equal(unauth.status, 401);
    assert.equal(unauth.headers.get('www-authenticate'), challenge);
    assert.deepEqual(await unauth.json(), { error: 'Unauthorized' });

    const api = await fetch(`${base}/api/sketches`, { headers: { accept: 'text/html' } });
    assert.equal(api.status, 401);
    assert.deepEqual(await api.json(), { error: 'Sign in required', login: '/login' });
  });
});
