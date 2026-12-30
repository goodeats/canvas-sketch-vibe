import { AsyncLocalStorage } from 'node:async_hooks';
import { createHash, timingSafeEqual } from 'node:crypto';
import type { IncomingHttpHeaders, IncomingMessage, Server } from 'node:http';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { ReadableStream as NodeWebReadableStream } from 'node:stream/web';
import { DEFAULT_DB_PATH } from '@canvas-sketch-vibe/triangle-core/store';
import { MCP_HTTP_MAX_REQUEST_BODY_BYTES } from '@canvas-sketch-vibe/triangle-mcp';
import { createHttpHandler } from '@canvas-sketch-vibe/triangle-mcp/http';
import type { Express, Request, Response } from 'express';
import type { Scope } from '../shared/mcp-grants.js';
import type { AuthConfig } from './auth/config.js';
import { workLimit } from './middleware/rate-limit.js';
import { resourceMetadataPath } from './oauth-discovery.js';
import { mountToken } from './oauth-routes.js';
import { oauthStore } from './oauth-store.js';
import { personalTokens } from './personal-tokens.js';

const hopByHop = new Set(['connection', 'keep-alive', 'transfer-encoding']);
const digest = (value: string) => createHash('sha256').update(value).digest();

function parseBearer(header: string | undefined): string | undefined {
  if (header === undefined) return undefined;
  const match = /^Bearer ([^\s]+)$/i.exec(header);
  return match?.[1];
}

function bearerMatches(provided: string, expected: string): boolean {
  return timingSafeEqual(digest(provided), digest(expected));
}

function rejectAuth(response: Response, status: 401 | 503, error: string, bearerChallenge = 'Bearer') {
  response.status(status).set('WWW-Authenticate', bearerChallenge).json({ error });
}

/**
 * Same JSON-RPC 413 the MCP SDK answers when `readRequestBody` sees `tooLarge`
 * (`requestBodyTooLargeMessage` in `@modelcontextprotocol/server`).
 */
function mcpBodyTooLargePayload() {
  return {
    jsonrpc: '2.0' as const,
    error: {
      code: -32000,
      message: `Payload Too Large: Request body must not exceed ${MCP_HTTP_MAX_REQUEST_BODY_BYTES} bytes`
    },
    id: null
  };
}

function declaredRequestBodyTooLarge(headers: IncomingHttpHeaders): boolean {
  const raw = headers['content-length'];
  if (raw === undefined) return false;
  const value = Number(Array.isArray(raw) ? raw[0] : raw);
  return Number.isFinite(value) && value > MCP_HTTP_MAX_REQUEST_BODY_BYTES;
}

function isMcpPost(request: IncomingMessage): boolean {
  if (request.method !== 'POST') return false;
  const path = (request.url ?? '').split('?')[0];
  return path === '/mcp';
}

/** Drop unread bytes so a 413/4xx does not RST the client before it reads the response. */
function discardUnreadRequestBody(request: IncomingMessage) {
  if (request.complete || request.destroyed) return;
  request.resume();
}

function rejectMcpBodyTooLarge(request: IncomingMessage, response: Response) {
  discardUnreadRequestBody(request);
  // Close after the 413 so a headers-only Expect client is not left waiting to fill Content-Length.
  response.set('Connection', 'close');
  response.status(413).json(mcpBodyTooLargePayload());
}

/**
 * Node auto-sends `100 Continue` unless `checkContinue` is handled. For an oversized
 * `POST /mcp`, skip that so a client with `Expect: 100-continue` never writes the body
 * (PAT-271). Other requests keep the default continue-then-handle path.
 */
function attachMcpCheckContinue(server: Server, app: Express) {
  server.on('checkContinue', (request, response) => {
    const tooLarge = isMcpPost(request) && declaredRequestBodyTooLarge(request.headers);
    if (!tooLarge) {
      response.writeContinue();
    }
    app(request, response);
  });
}

/** Canonical `scheme://host[:port]` origins from `MCP_ALLOWED_ORIGINS` (comma-separated). */
function parseAllowedOrigins(value: string | undefined): string[] {
  if (!value) return [];
  const origins: string[] = [];
  for (const part of value.split(',')) {
    const item = part.trim();
    if (!item) continue;
    const origin = canonicalOrigin(item);
    if (origin !== undefined) origins.push(origin);
  }
  return origins;
}

function canonicalOrigin(value: string): string | undefined {
  try {
    const origin = new URL(value).origin;
    return origin === 'null' ? undefined : origin;
  } catch {
    return undefined;
  }
}

function requestOrigin(request: Request): string | undefined {
  const host = request.get('host');
  if (host === undefined) return undefined;
  return canonicalOrigin(`${request.protocol}://${host}`);
}

function originAllowed(originHeader: string, request: Request, extra: ReadonlySet<string>): boolean {
  const incoming = canonicalOrigin(originHeader);
  if (incoming === undefined) return false;
  const self = requestOrigin(request);
  return incoming === self || extra.has(incoming);
}

function abortOnDisconnect(request: Request, response: Response): AbortSignal {
  const abort = new AbortController();
  const cancel = () => {
    if (!abort.signal.aborted) abort.abort();
  };
  request.on('close', () => {
    if (!request.complete) cancel();
  });
  response.on('close', () => {
    if (!response.writableEnded) cancel();
  });
  return abort.signal;
}

async function pipeMcp(request: Request, response: Response, handler: ReturnType<typeof createHttpHandler>) {
  const signal = abortOnDisconnect(request, response);
  const url = `${request.protocol}://${request.get('host') ?? '127.0.0.1'}${request.originalUrl}`;
  const headers = new Headers();
  for (const [key, value] of Object.entries(request.headers)) {
    if (value === undefined || hopByHop.has(key)) continue;
    headers.set(key, Array.isArray(value) ? value.join(', ') : value);
  }

  const init: RequestInit = { method: request.method, headers, signal };
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    init.body = Readable.toWeb(request as unknown as Readable);
    init.duplex = 'half';
  }

  let mcpResponse: globalThis.Response;
  try {
    mcpResponse = await handler.fetch(new globalThis.Request(url, init));
  } catch (error) {
    discardUnreadRequestBody(request);
    if (signal.aborted || request.destroyed) return;
    throw error;
  }

  // SDK 413 (chunked over-limit) returns without finishing the body. Dump the rest so
  // ending the HTTP response does not RST a client that is still writing (PAT-271).
  discardUnreadRequestBody(request);

  if (signal.aborted || response.writableEnded || response.headersSent) return;

  response.status(mcpResponse.status);
  mcpResponse.headers.forEach((value, key) => {
    if (!hopByHop.has(key)) response.setHeader(key, value);
  });

  if (!mcpResponse.body) {
    response.end();
    return;
  }

  try {
    await pipeline(Readable.fromWeb(mcpResponse.body as NodeWebReadableStream), response);
  } catch (error) {
    if (signal.aborted || request.destroyed || response.destroyed) return;
    throw error;
  }
}

/**
 * Mount stateless Streamable HTTP MCP at POST `/mcp`, in front of the browser auth gate.
 * A configured owner can issue personal grants without a shared secret.
 * Origin and Bearer checks run before the body is read.
 */
export function mountMcp(
  app: Express,
  issuer: string,
  batches: ReturnType<typeof workLimit>,
  auth?: AuthConfig
) {
  const batchCheck = new AsyncLocalStorage<() => Promise<number>>();
  const limit = workLimit(120, 240);
  const expected = process.env.MCP_BEARER_TOKEN;
  const dbPath = process.env.ART_DB_PATH ?? DEFAULT_DB_PATH;
  const tokenPath = dbPath === ':memory:' ? dbPath : dbPath + '.mcp.sqlite';
  const oauth = auth && oauthStore(tokenPath, auth);
  if (oauth) mountToken(app, oauth);
  const grants = auth ? personalTokens(tokenPath, auth) : undefined;
  const handlers = new Map<string, ReturnType<typeof createHttpHandler>>();
  function forScopes(scopes?: Scope[]) {
    const key = scopes?.slice().sort().join(',') ?? 'operator';
    const existing = handlers.get(key);
    if (existing) return existing;
    const handler = createHttpHandler({
      dbPath,
      scopes,
      batchRetryAfter: () => {
        const check = batchCheck.getStore();
        if (!check) throw new Error('Missing HTTP context');
        return check();
      }
    });
    handlers.set(key, handler);
    return handler;
  }
  const extraOrigins = new Set(parseAllowedOrigins(process.env.MCP_ALLOWED_ORIGINS));

  const guard = (request: Request, response: Response, next: () => void) => {
    const origin = request.get('origin');
    if (origin !== undefined && !originAllowed(origin, request, extraOrigins)) {
      discardUnreadRequestBody(request);
      response.status(403).json({ error: 'Origin not allowed' });
      return;
    }
    if (!expected && !grants) {
      discardUnreadRequestBody(request);
      rejectAuth(response, 503, 'MCP is not configured');
      return;
    }
    next();
  };

  app.post('/mcp', guard, async (request, response) => {
    const token = parseBearer(request.get('authorization'));
    const operator = token && expected && bearerMatches(token, expected);
    const scopes = token && !operator ? (grants?.authorize(token) ?? oauth?.authorize(token)) : undefined;
    if (!token || (!operator && !scopes)) {
      discardUnreadRequestBody(request);
      rejectAuth(
        response,
        401,
        'Unauthorized',
        `Bearer resource_metadata="${issuer}${resourceMetadataPath}"`
      );
      return;
    }
    // Refuse before the SDK so we never wait on body bytes (same 413 payload as the SDK).
    if (declaredRequestBodyTooLarge(request.headers)) {
      rejectMcpBodyTooLarge(request, response);
      return;
    }
    const key = digest(token).toString('hex');
    if (await limit.reject(request, response, key)) return;
    await batchCheck.run(
      () => batches.check(request, key),
      () => pipeMcp(request, response, forScopes(scopes))
    );
  });

  app.all('/mcp', guard, (request, response) => {
    discardUnreadRequestBody(request);
    response.status(405).set('Allow', 'POST').json({ error: 'Method not allowed' });
  });

  const listen = app.listen.bind(app);
  app.listen = ((...args: unknown[]) => {
    const server = (listen as (...listenArgs: unknown[]) => Server)(...args);
    attachMcpCheckContinue(server, app);
    return server;
  }) as Express['listen'];

  return {
    oauth,
    manage(request: Request, response: Response) {
      if (!grants) return response.sendStatus(503);
      const origin = requestOrigin(request);
      if (!origin || request.get('origin') !== origin) return response.sendStatus(403);
      if (oauth && request.params.action === 'apps') return response.json(oauth.apps());
      if (oauth && request.params.action === 'disconnect') {
        if (typeof request.body?.id !== 'string') return response.sendStatus(400);
        oauth.disconnect(request.body.id);
        return response.json(oauth.apps());
      }
      if (request.params.action === 'list') return response.json(grants.list());
      if (request.params.action === 'revoke') {
        if (typeof request.body?.id !== 'string') return response.sendStatus(400);
        grants.revoke(request.body.id);
        return response.json({ tokens: grants.list() });
      }
      if (request.params.action !== 'generate') return response.sendStatus(404);
      const grant = grants.issue(request.body);
      return grant ? response.json({ grant, tokens: grants.list() }) : response.sendStatus(400);
    },
    close: async () => {
      oauth?.close();
      grants?.close();
      await Promise.all([...handlers.values()].map((handler) => handler.close()));
    }
  };
}
