#!/usr/bin/env node
/**
 * Authenticated MCP smoke checks for post-deploy (PAT-409).
 *
 * Modes:
 *   staging — initialize, tools/list, draft_recipe, validate_recipe, tiny run_batch
 *   prod    — initialize, tools/list (required tools), validate_recipe only (read-only)
 *
 * Tokens come from GitHub Actions secrets. Never print or log token values.
 *
 *   MCP_SMOKE_URL=https://staging.traingles.com MCP_SMOKE_TOKEN_STAGING=… \
 *     node --experimental-strip-types scripts/mcp-smoke.ts --mode staging
 *
 *   MCP_SMOKE_URL=https://traingles.com MCP_SMOKE_TOKEN_PROD=… \
 *     node --experimental-strip-types scripts/mcp-smoke.ts --mode prod
 *
 * Missing token → clear notice + exit 0 (do not fail deploys before the secret exists).
 */

import { pathToFileURL } from 'node:url';

export type SmokeMode = 'staging' | 'prod';

export const REQUIRED_PROD_TOOLS = ['draft_recipe', 'tweak_recipe', 'run_batch'] as const;

/** Small valid recipe for prod validate_recipe (no DeepSeek, no DB writes). */
export const TINY_SMOKE_RECIPE = {
  schemaVersion: 1,
  name: 'mcp-smoke-fixture',
  canvas: { width: 64, height: 64, background: '#102018' },
  layers: [
    {
      designs: {
        layout: { style: 'random', count: 2 },
        size: { min: 20, max: 20, format: 'percent', basis: 'canvas-width' },
        palette: ['#e8f5e9'],
        fill: { basis: 'defined', color: '#e8f5e9' }
      }
    }
  ]
} as const;

export const STAGING_DRAFT_PROMPT =
  'Solid dark green (#102018) 64x64 canvas with two small pale green triangles. Keep the recipe tiny.';

export const STAGING_DRAFT_WIDTH = 64;
export const STAGING_DRAFT_HEIGHT = 64;

const DEFAULT_URLS: Record<SmokeMode, string> = {
  staging: 'https://staging.traingles.com',
  prod: 'https://traingles.com'
};

const TOKEN_ENV: Record<SmokeMode, string> = {
  staging: 'MCP_SMOKE_TOKEN_STAGING',
  prod: 'MCP_SMOKE_TOKEN_PROD'
};

export type ResolvedSmokeConfig =
  | { kind: 'run'; mode: SmokeMode; url: string; token: string; tokenEnv: string }
  | { kind: 'skip'; mode: SmokeMode; notice: string; tokenEnv: string }
  | { kind: 'error'; message: string };

export function parseMode(argv: string[]): SmokeMode | null {
  const idx = argv.indexOf('--mode');
  if (idx < 0 || idx + 1 >= argv.length) return null;
  const value = argv[idx + 1];
  if (value === 'staging' || value === 'prod') return value;
  return null;
}

export function resolveSmokeConfig(
  mode: SmokeMode,
  env: NodeJS.Dict<string> = process.env
): ResolvedSmokeConfig {
  const tokenEnv = TOKEN_ENV[mode];
  const rawToken = env[tokenEnv];
  const token = typeof rawToken === 'string' ? rawToken.trim() : '';
  if (!token) {
    return {
      kind: 'skip',
      mode,
      tokenEnv,
      notice: `${tokenEnv} is not set; skipping authenticated ${mode} MCP smoke`
    };
  }

  const urlEnv = env.MCP_SMOKE_URL?.trim() || env.STAGING_SMOKE_URL?.trim();
  const url = (urlEnv || DEFAULT_URLS[mode]).replace(/\/$/, '');
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return { kind: 'error', message: `MCP smoke URL must be http(s): ${url}` };
    }
  } catch {
    return { kind: 'error', message: `MCP smoke URL is invalid: ${url}` };
  }

  return { kind: 'run', mode, url, token, tokenEnv };
}

/** Replace secret substrings so logs never leak tokens. */
export function redactSecrets(text: string, secrets: readonly string[]): string {
  let out = text;
  for (const secret of secrets) {
    if (!secret) continue;
    out = out.split(secret).join('[redacted]');
  }
  return out;
}

export type JsonRpcResponse = {
  jsonrpc?: string;
  id?: unknown;
  result?: unknown;
  error?: { code?: number; message?: string; data?: unknown };
};

/** Parse a Streamable HTTP MCP body (JSON or SSE `data:` lines). */
export function parseJsonRpcBody(body: string, contentType: string | null = null): JsonRpcResponse {
  const trimmed = body.trim();
  if (!trimmed) throw new Error('empty MCP response body');

  const looksSse =
    (contentType ?? '').includes('text/event-stream') ||
    trimmed.startsWith('event:') ||
    trimmed.includes('\ndata: ');

  if (looksSse) {
    const data = trimmed
      .split('\n')
      .filter((line) => line.startsWith('data: '))
      .map((line) => line.slice('data: '.length))
      .join('');
    if (!data) throw new Error('SSE MCP response had no data lines');
    return JSON.parse(data) as JsonRpcResponse;
  }

  return JSON.parse(trimmed) as JsonRpcResponse;
}

export function toolNamesFromListResult(result: unknown): string[] {
  if (!result || typeof result !== 'object') return [];
  const tools = (result as { tools?: unknown }).tools;
  if (!Array.isArray(tools)) return [];
  return tools
    .map((tool) =>
      tool && typeof tool === 'object' && typeof (tool as { name?: unknown }).name === 'string'
        ? (tool as { name: string }).name
        : null
    )
    .filter((name): name is string => Boolean(name));
}

export function missingRequiredTools(
  listed: readonly string[],
  required: readonly string[] = REQUIRED_PROD_TOOLS
): string[] {
  const have = new Set(listed);
  return required.filter((name) => !have.has(name));
}

export type ToolCallPayload = {
  isError: boolean;
  structured: unknown;
  text: string;
};

export function parseToolCallPayload(result: unknown): ToolCallPayload {
  if (!result || typeof result !== 'object') {
    throw new Error('tools/call result was not an object');
  }
  const record = result as {
    isError?: unknown;
    structuredContent?: unknown;
    content?: { type?: string; text?: string }[];
  };
  const textBlock = Array.isArray(record.content)
    ? record.content.find((block) => block?.type === 'text' && typeof block.text === 'string')
    : undefined;
  const text = textBlock?.text ?? '';
  let structured = record.structuredContent;
  if (structured === undefined && text) {
    try {
      structured = JSON.parse(text);
    } catch {
      structured = undefined;
    }
  }
  return {
    isError: record.isError === true,
    structured,
    text
  };
}

export function assertDraftRecipeSuccess(payload: ToolCallPayload): unknown {
  if (payload.isError) {
    const code =
      payload.structured &&
      typeof payload.structured === 'object' &&
      (payload.structured as { error?: { code?: string } }).error?.code;
    throw new Error(
      `draft_recipe failed${code ? ` (${code})` : ''}: ${payload.text.slice(0, 400) || 'isError'}`
    );
  }
  const structured = payload.structured;
  if (!structured || typeof structured !== 'object') {
    throw new Error('draft_recipe returned no structured recipe JSON');
  }
  const errorCode = (structured as { error?: { code?: string } }).error?.code;
  if (errorCode === 'validation_failed' || errorCode) {
    throw new Error(`draft_recipe returned error code ${errorCode}`);
  }
  const recipe = (structured as { recipe?: unknown }).recipe;
  if (!recipe || typeof recipe !== 'object') {
    throw new Error('draft_recipe response missing recipe object');
  }
  return recipe;
}

export function assertValidateRecipeOk(payload: ToolCallPayload): void {
  if (payload.isError) {
    throw new Error(`validate_recipe failed: ${payload.text.slice(0, 400) || 'isError'}`);
  }
  const structured = payload.structured;
  if (!structured || typeof structured !== 'object') {
    throw new Error('validate_recipe returned no structured content');
  }
  if ((structured as { ok?: unknown }).ok !== true) {
    throw new Error(`validate_recipe did not return ok: true (${JSON.stringify(structured).slice(0, 200)})`);
  }
}

export function assertBatchSummary(payload: ToolCallPayload, minCount = 2): void {
  if (payload.isError) {
    throw new Error(`run_batch failed: ${payload.text.slice(0, 400) || 'isError'}`);
  }
  const structured = payload.structured;
  if (!structured || typeof structured !== 'object') {
    throw new Error('run_batch returned no structured summary');
  }
  const count = (structured as { count?: unknown }).count;
  if (typeof count !== 'number' || count < minCount) {
    throw new Error(`run_batch expected at least ${minCount} variants, got ${String(count)}`);
  }
}

export function buildStagingBatchSpec(recipe: unknown) {
  return {
    name: 'mcp-smoke-staging',
    base: recipe,
    mode: 'grid' as const,
    seeds: { mode: 'fixed' as const, seed: 'mcp-smoke' },
    axes: [{ path: 'canvas.width', values: [64, 72] }],
    max: 4
  };
}

type FetchLike = typeof fetch;

export type McpRpcClient = {
  rpc: (method: string, params?: unknown, timeoutMs?: number) => Promise<unknown>;
};

export function createMcpRpcClient(url: string, token: string, fetchImpl: FetchLike = fetch): McpRpcClient {
  let nextId = 1;
  return {
    async rpc(method, params = {}, timeoutMs = 60_000) {
      const id = nextId++;
      const body = JSON.stringify({
        jsonrpc: '2.0',
        id,
        method,
        params
      });
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      let response: Response;
      try {
        response = await fetchImpl(`${url}/mcp`, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            accept: 'application/json, text/event-stream',
            authorization: `Bearer ${token}`
          },
          body,
          signal: controller.signal
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        throw new Error(`MCP ${method} request failed: ${redactSecrets(message, [token])}`);
      } finally {
        clearTimeout(timer);
      }

      const raw = await response.text();
      if (!response.ok) {
        throw new Error(
          `MCP ${method} HTTP ${response.status}: ${redactSecrets(raw.slice(0, 300), [token])}`
        );
      }

      let rpc: JsonRpcResponse;
      try {
        rpc = parseJsonRpcBody(raw, response.headers.get('content-type'));
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        throw new Error(`MCP ${method} response parse failed: ${message}`);
      }

      if (rpc.error) {
        throw new Error(
          `MCP ${method} JSON-RPC error ${rpc.error.code ?? '?'}: ${redactSecrets(
            String(rpc.error.message ?? 'unknown'),
            [token]
          )}`
        );
      }
      return rpc.result;
    }
  };
}

export async function runInitialize(client: McpRpcClient): Promise<void> {
  const result = await client.rpc('initialize', {
    protocolVersion: '2025-11-25',
    capabilities: {},
    clientInfo: { name: 'canvas-sketch-vibe-mcp-smoke', version: '1.0.0' }
  });
  if (!result || typeof result !== 'object') {
    throw new Error('initialize returned no result');
  }
  const protocolVersion = (result as { protocolVersion?: unknown }).protocolVersion;
  if (typeof protocolVersion !== 'string' || !protocolVersion) {
    throw new Error('initialize missing protocolVersion');
  }
}

export async function runToolsList(client: McpRpcClient): Promise<string[]> {
  const result = await client.rpc('tools/list', {});
  const names = toolNamesFromListResult(result);
  if (names.length === 0) throw new Error('tools/list returned no tools');
  return names;
}

export async function callTool(
  client: McpRpcClient,
  name: string,
  args: unknown,
  timeoutMs?: number
): Promise<ToolCallPayload> {
  const result = await client.rpc('tools/call', { name, arguments: args }, timeoutMs);
  return parseToolCallPayload(result);
}

export async function runStagingSmoke(
  client: McpRpcClient,
  log: (line: string) => void = console.log
): Promise<void> {
  await runInitialize(client);
  log('MCP initialize ok');

  const tools = await runToolsList(client);
  const missing = missingRequiredTools(tools);
  if (missing.length) {
    throw new Error(`tools/list missing required tools: ${missing.join(', ')}`);
  }
  log(`MCP tools/list ok (${tools.length} tools)`);

  const draft = await callTool(
    client,
    'draft_recipe',
    {
      prompt: STAGING_DRAFT_PROMPT,
      width: STAGING_DRAFT_WIDTH,
      height: STAGING_DRAFT_HEIGHT
    },
    180_000
  );
  const recipe = assertDraftRecipeSuccess(draft);
  log('MCP draft_recipe ok');

  const validated = await callTool(client, 'validate_recipe', { recipe });
  assertValidateRecipeOk(validated);
  log('MCP validate_recipe ok');

  const batch = await callTool(client, 'run_batch', buildStagingBatchSpec(recipe), 120_000);
  assertBatchSummary(batch, 2);
  log('MCP run_batch ok');
}

export async function runProdSmoke(
  client: McpRpcClient,
  log: (line: string) => void = console.log
): Promise<void> {
  await runInitialize(client);
  log('MCP initialize ok');

  const tools = await runToolsList(client);
  const missing = missingRequiredTools(tools);
  if (missing.length) {
    throw new Error(`tools/list missing required tools: ${missing.join(', ')}`);
  }
  log(`MCP tools/list ok (required tools present)`);

  const validated = await callTool(client, 'validate_recipe', { recipe: TINY_SMOKE_RECIPE });
  assertValidateRecipeOk(validated);
  log('MCP validate_recipe ok (read-only)');
}

export async function main(argv = process.argv.slice(2), env = process.env): Promise<number> {
  const mode = parseMode(argv);
  if (!mode) {
    console.error('::error::usage: mcp-smoke.ts --mode staging|prod');
    return 1;
  }

  const config = resolveSmokeConfig(mode, env);
  if (config.kind === 'skip') {
    console.log(`::notice::${config.notice}`);
    return 0;
  }
  if (config.kind === 'error') {
    console.error(`::error::${config.message}`);
    return 1;
  }

  const client = createMcpRpcClient(config.url, config.token);
  try {
    if (config.mode === 'staging') await runStagingSmoke(client);
    else await runProdSmoke(client);
    console.log(`${config.mode} MCP smoke passed`);
    return 0;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`::error::${config.mode} MCP smoke failed: ${redactSecrets(message, [config.token])}`);
    return 1;
  }
}

const isDirectRun = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectRun) {
  main().then((code) => {
    process.exitCode = code;
  });
}
