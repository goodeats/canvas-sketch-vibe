import { createServer } from 'node:http';
import { describe, expect, it } from 'vitest';
import {
  assertBatchSummary,
  assertDraftRecipeSuccess,
  assertValidateRecipeOk,
  buildStagingBatchSpec,
  createMcpRpcClient,
  missingRequiredTools,
  parseJsonRpcBody,
  parseMode,
  parseToolCallPayload,
  REQUIRED_PROD_TOOLS,
  redactSecrets,
  resolveSmokeConfig,
  runProdSmoke,
  runStagingSmoke,
  TINY_SMOKE_RECIPE,
  toolNamesFromListResult
} from './mcp-smoke.js';

const secretToken = 'super-secret-mcp-smoke-token-do-not-leak';

describe('parseMode / resolveSmokeConfig', () => {
  it('parses --mode staging|prod and rejects unknown modes', () => {
    expect(parseMode(['--mode', 'staging'])).toBe('staging');
    expect(parseMode(['--mode', 'prod'])).toBe('prod');
    expect(parseMode(['--mode', 'dev'])).toBeNull();
    expect(parseMode([])).toBeNull();
  });

  it('skips when the mode token secret is unset or blank', () => {
    const skip = resolveSmokeConfig('staging', { MCP_SMOKE_URL: 'https://staging.traingles.com' });
    expect(skip).toMatchObject({
      kind: 'skip',
      tokenEnv: 'MCP_SMOKE_TOKEN_STAGING'
    });
    if (skip.kind === 'skip') {
      expect(skip.notice).toContain('MCP_SMOKE_TOKEN_STAGING');
      expect(skip.notice).toContain('skipping');
    }

    const blank = resolveSmokeConfig('prod', { MCP_SMOKE_TOKEN_PROD: '   ' });
    expect(blank.kind).toBe('skip');
  });

  it('resolves a run config with trimmed token and default host per mode', () => {
    const staging = resolveSmokeConfig('staging', {
      MCP_SMOKE_TOKEN_STAGING: `  ${secretToken}  `
    });
    expect(staging).toEqual({
      kind: 'run',
      mode: 'staging',
      url: 'https://staging.traingles.com',
      token: secretToken,
      tokenEnv: 'MCP_SMOKE_TOKEN_STAGING'
    });

    const prod = resolveSmokeConfig('prod', {
      MCP_SMOKE_TOKEN_PROD: secretToken,
      MCP_SMOKE_URL: 'https://traingles.com/'
    });
    expect(prod).toMatchObject({
      kind: 'run',
      mode: 'prod',
      url: 'https://traingles.com',
      token: secretToken
    });
  });
});

describe('redactSecrets / JSON-RPC parse helpers', () => {
  it('redacts every secret occurrence and never leaves the raw token', () => {
    const text = `Authorization Bearer ${secretToken} and again ${secretToken}`;
    const redacted = redactSecrets(text, [secretToken]);
    expect(redacted).not.toContain(secretToken);
    expect(redacted).toContain('[redacted]');
  });

  it('parses application/json and SSE data lines into JSON-RPC envelopes', () => {
    const json = parseJsonRpcBody(JSON.stringify({ jsonrpc: '2.0', id: 1, result: { ok: true } }));
    expect(json.result).toEqual({ ok: true });

    const sse = parseJsonRpcBody(
      'event: message\ndata: {"jsonrpc":"2.0","id":2,"result":{"tools":[{"name":"roll"}]}}\n\n',
      'text/event-stream'
    );
    expect(toolNamesFromListResult(sse.result)).toEqual(['roll']);
  });

  it('lists missing required tools and parses tool call payloads', () => {
    expect(missingRequiredTools(['roll', 'validate_recipe'])).toEqual([...REQUIRED_PROD_TOOLS]);
    expect(missingRequiredTools([...REQUIRED_PROD_TOOLS, 'roll'])).toEqual([]);

    const ok = parseToolCallPayload({
      structuredContent: { ok: true },
      content: [{ type: 'text', text: '{"ok":true}' }]
    });
    expect(ok.isError).toBe(false);
    expect(ok.structured).toEqual({ ok: true });

    const fromText = parseToolCallPayload({
      isError: true,
      content: [{ type: 'text', text: '{"error":{"code":"validation_failed"}}' }]
    });
    expect(fromText.isError).toBe(true);
    expect(fromText.structured).toEqual({ error: { code: 'validation_failed' } });
  });
});

describe('assert* recipe/batch helpers', () => {
  it('accepts a valid draft → validate → batch chain and rejects error shapes', () => {
    const recipe = { ...TINY_SMOKE_RECIPE, name: 'drafted' };
    expect(
      assertDraftRecipeSuccess({
        isError: false,
        structured: { recipe, warnings: [] },
        text: JSON.stringify({ recipe, warnings: [] })
      })
    ).toEqual(recipe);

    expect(() =>
      assertDraftRecipeSuccess({
        isError: true,
        structured: { error: { code: 'validation_failed' } },
        text: 'bad'
      })
    ).toThrow(/validation_failed/);

    assertValidateRecipeOk({
      isError: false,
      structured: { ok: true, schemaVersion: 1, name: 'x', warnings: [] },
      text: ''
    });
    expect(() => assertValidateRecipeOk({ isError: false, structured: { ok: false }, text: '' })).toThrow(
      /ok: true/
    );

    assertBatchSummary(
      {
        isError: false,
        structured: { count: 2, batchId: 'b1' },
        text: ''
      },
      2
    );
    expect(() => assertBatchSummary({ isError: false, structured: { count: 1 }, text: '' }, 2)).toThrow(
      /at least 2/
    );

    const spec = buildStagingBatchSpec(recipe);
    expect(spec.axes[0].values).toHaveLength(2);
    expect(spec.max).toBeLessThanOrEqual(4);
  });
});

describe('MCP smoke against a local Streamable-style server', () => {
  it('runs staging and prod flows and never prints the bearer token', async () => {
    let draftCalls = 0;
    let batchCalls = 0;
    let validateCalls = 0;

    const server = createServer((request, response) => {
      const auth = request.headers.authorization ?? '';
      if (auth !== `Bearer ${secretToken}`) {
        response.writeHead(401, { 'WWW-Authenticate': 'Bearer' });
        response.end(JSON.stringify({ error: 'Unauthorized' }));
        return;
      }

      const chunks: Buffer[] = [];
      request.on('data', (chunk) => chunks.push(chunk));
      request.on('end', () => {
        const rpc = JSON.parse(Buffer.concat(chunks).toString('utf8')) as {
          id: number;
          method: string;
          params?: { name?: string; arguments?: Record<string, unknown> };
        };

        const respond = (result: unknown) => {
          response.writeHead(200, { 'content-type': 'text/event-stream' });
          response.end(`event: message\ndata: ${JSON.stringify({ jsonrpc: '2.0', id: rpc.id, result })}\n\n`);
        };

        if (rpc.method === 'initialize') {
          respond({
            protocolVersion: '2025-11-25',
            capabilities: { tools: {} },
            serverInfo: { name: 'triangle', version: '0.0.0' }
          });
          return;
        }
        if (rpc.method === 'tools/list') {
          respond({
            tools: [
              { name: 'draft_recipe' },
              { name: 'tweak_recipe' },
              { name: 'run_batch' },
              { name: 'validate_recipe' }
            ]
          });
          return;
        }
        if (rpc.method === 'tools/call' && rpc.params?.name === 'draft_recipe') {
          draftCalls += 1;
          const recipe = { ...TINY_SMOKE_RECIPE, name: 'staged-draft' };
          respond({
            content: [{ type: 'text', text: JSON.stringify({ recipe, warnings: [] }) }],
            structuredContent: { recipe, warnings: [] }
          });
          return;
        }
        if (rpc.method === 'tools/call' && rpc.params?.name === 'validate_recipe') {
          validateCalls += 1;
          respond({
            content: [{ type: 'text', text: '{"ok":true}' }],
            structuredContent: { ok: true, schemaVersion: 1, name: 'x', warnings: [] }
          });
          return;
        }
        if (rpc.method === 'tools/call' && rpc.params?.name === 'run_batch') {
          batchCalls += 1;
          respond({
            content: [{ type: 'text', text: '{"count":2,"batchId":"smoke"}' }],
            structuredContent: { count: 2, batchId: 'smoke' }
          });
          return;
        }
        response.writeHead(500);
        response.end('unexpected');
      });
    });

    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('no port');
    const url = `http://127.0.0.1:${address.port}`;
    const logs: string[] = [];
    const log = (line: string) => logs.push(line);

    try {
      const client = createMcpRpcClient(url, secretToken);
      await runStagingSmoke(client, log);
      expect(draftCalls).toBe(1);
      expect(validateCalls).toBe(1);
      expect(batchCalls).toBe(1);

      await runProdSmoke(client, log);
      expect(validateCalls).toBe(2);
      expect(batchCalls).toBe(1);

      const joined = logs.join('\n');
      expect(joined).not.toContain(secretToken);
      expect(joined).toContain('draft_recipe ok');
      expect(joined).toContain('read-only');
    } finally {
      await new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      });
    }
  });

  it('fails staging smoke when draft_recipe returns validation_failed', async () => {
    const server = createServer((request, response) => {
      const chunks: Buffer[] = [];
      request.on('data', (chunk) => chunks.push(chunk));
      request.on('end', () => {
        const rpc = JSON.parse(Buffer.concat(chunks).toString('utf8')) as {
          id: number;
          method: string;
          params?: { name?: string };
        };
        const respond = (result: unknown) => {
          response.writeHead(200, { 'content-type': 'application/json' });
          response.end(JSON.stringify({ jsonrpc: '2.0', id: rpc.id, result }));
        };
        if (rpc.method === 'initialize') {
          respond({ protocolVersion: '2025-11-25', capabilities: {}, serverInfo: { name: 't' } });
          return;
        }
        if (rpc.method === 'tools/list') {
          respond({
            tools: REQUIRED_PROD_TOOLS.map((name) => ({ name }))
          });
          return;
        }
        if (rpc.method === 'tools/call' && rpc.params?.name === 'draft_recipe') {
          respond({
            isError: true,
            content: [{ type: 'text', text: '{"error":{"code":"validation_failed"}}' }],
            structuredContent: { error: { code: 'validation_failed', message: 'Invalid JSON', attempts: 3 } }
          });
          return;
        }
        response.writeHead(500);
        response.end('unexpected');
      });
    });

    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('no port');
    const client = createMcpRpcClient(`http://127.0.0.1:${address.port}`, secretToken);

    try {
      await expect(runStagingSmoke(client, () => {})).rejects.toThrow(/validation_failed/);
    } finally {
      await new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      });
    }
  });
});
