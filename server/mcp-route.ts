import { AsyncLocalStorage } from 'node:async_hooks';
import { createHash, timingSafeEqual } from 'node:crypto';
import type { IncomingHttpHeaders, IncomingMessage, Server } from 'node:http';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { ReadableStream as NodeWebReadableStream } from 'node:stream/web';
import { DEFAULT_DB_PATH } from '@canvas-sketch-vibe/triangle-core/store';
import { MCP_HTTP_MAX_REQUEST_BODY_BYTES } from '@canvas-sketch-vibe/triangle-mcp';
import { createHttpHandler } from '@canvas-sketch-vibe/triangle-mcp/http';
import type { Express, Request, RequestHandler, Response } from 'express';
import type { Scope } from '../shared/mcp-grants.js';
import type { App } from './app.js';
import type { AuthConfig } from './auth/config.js';
import { signedIn } from './auth/flow.js';
import { authGate } from './middleware/auth-gate.js';
import { workLimit } from './middleware/rate-limit.js';
import { resourceMetadataPath } from './oauth-discovery.js';
import { mountToken } from './oauth-routes.js';
import { oauthStore } from './oauth-store.js';
import { personalTokens } from './personal-tokens.js';
import { assertGifMagic, GifDecodeError } from './services/decode-gif.js';
import { resolveArtifactSigningSecret, verifyArtifactAccess } from './services/mcp-artifact-access.js';
import {
  createMcpArtifactStore,
  MCP_GIF_CONTENT_TYPE,
  MCP_UPLOAD_MAX_BYTES
} from './services/mcp-artifact-store.js';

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

function readRawBody(request: IncomingMessage, maxBytes: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;
    let settled = false;
    const fail = (error: Error) => {
      if (settled) return;
      settled = true;
      discardUnreadRequestBody(request);
      reject(error);
    };
    request.on('data', (chunk: Buffer) => {
      total += chunk.byteLength;
      if (total > maxBytes) {
        fail(Object.assign(new Error('Payload Too Large'), { status: 413 as const }));
        return;
      }
      chunks.push(chunk);
    });
    request.on('end', () => {
      if (settled) return;
      settled = true;
      resolve(Buffer.concat(chunks, total));
    });
    request.on('error', (error) => fail(error));
  });
}

function contentTypeIsGif(header: string | undefined): boolean {
  if (!header) return false;
  const type = header.split(';', 1)[0]?.trim().toLowerCase() ?? '';
  return type === MCP_GIF_CONTENT_TYPE || type === 'application/octet-stream';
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
  const tokenPath = dbPath === ':memory:' ? dbPath : `${dbPath}.mcp.sqlite`;
  const artifacts = createMcpArtifactStore(dbPath);
  const oauth = auth && oauthStore(tokenPath, auth);
  if (oauth) mountToken(app, oauth);
  const grants = auth ? personalTokens(tokenPath, auth) : undefined;
  const artifactSignSecret = resolveArtifactSigningSecret(process.env, auth?.sessionSecret);
  const handlers = new Map<string, ReturnType<typeof createHttpHandler>>();
  function forScopes(scopes?: Scope[]) {
    const key = scopes?.slice().sort().join(',') ?? 'operator';
    const existing = handlers.get(key);
    if (existing) return existing;
    const handler = createHttpHandler({
      dbPath,
      scopes,
      artifacts,
      artifactSignSecret,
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

  function authorizeMcp(
    request: Request,
    response: Response,
    required?: Scope
  ): { token: string; scopes?: Scope[] } | undefined {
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
      return undefined;
    }
    if (required && !operator && scopes && !scopes.includes(required)) {
      discardUnreadRequestBody(request);
      response.status(403).json({ error: `Missing required scope: ${required}` });
      return undefined;
    }
    return { token, scopes: operator ? undefined : scopes };
  }

  app.post('/mcp', guard, async (request, response) => {
    const authz = authorizeMcp(request, response);
    if (!authz) return;
    // Refuse before the SDK so we never wait on body bytes (same 413 payload as the SDK).
    if (declaredRequestBodyTooLarge(request.headers)) {
      rejectMcpBodyTooLarge(request, response);
      return;
    }
    const key = digest(authz.token).toString('hex');
    if (await limit.reject(request, response, key)) return;
    await batchCheck.run(
      () => batches.check(request, key),
      () => pipeMcp(request, response, forScopes(authz.scopes))
    );
  });

  app.all('/mcp', guard, (request, response) => {
    discardUnreadRequestBody(request);
    response.status(405).set('Allow', 'POST').json({ error: 'Method not allowed' });
  });

  /**
   * Authenticated GIF upload for `retile_gif` (PAT-485). Same Bearer auth as `/mcp`,
   * including OAuth / personal grants that carry the `generate` scope. Raw body only
   * (image/gif), so agents never put GIF base64 into the 4 MiB MCP JSON body.
   */
  app.post('/api/mcp/uploads', guard, async (request, response) => {
    const authz = authorizeMcp(request, response, 'generate');
    if (!authz) return;
    if (!contentTypeIsGif(request.get('content-type'))) {
      discardUnreadRequestBody(request);
      response.status(415).json({ error: 'Content-Type must be image/gif' });
      return;
    }
    const declared = request.headers['content-length'];
    if (declared !== undefined) {
      const length = Number(Array.isArray(declared) ? declared[0] : declared);
      if (Number.isFinite(length) && length > MCP_UPLOAD_MAX_BYTES) {
        discardUnreadRequestBody(request);
        response.status(413).json({ error: `Upload must not exceed ${MCP_UPLOAD_MAX_BYTES} bytes` });
        return;
      }
    }
    const key = digest(authz.token).toString('hex');
    if (await limit.reject(request, response, key)) return;
    let bytes: Buffer;
    try {
      bytes = await readRawBody(request, MCP_UPLOAD_MAX_BYTES);
    } catch (error) {
      if ((error as { status?: number }).status === 413) {
        response.status(413).json({ error: `Upload must not exceed ${MCP_UPLOAD_MAX_BYTES} bytes` });
        return;
      }
      throw error;
    }
    try {
      assertGifMagic(bytes, 'upload');
      const record = artifacts.putUpload(bytes);
      response.status(201).json({
        uploadId: record.id,
        contentType: record.contentType,
        byteLength: record.byteLength
      });
    } catch (error) {
      if (error instanceof GifDecodeError) {
        response.status(400).json({ error: error.message });
        return;
      }
      response.status(400).json({ error: (error as Error).message });
    }
  });

  // createApp attaches the shared store before it starts accepting requests.
  let gate: ReturnType<typeof authGate> | undefined;
  const owner: RequestHandler = (req, res, next) => {
    if (!auth) return next();
    const { store } = app as App;
    gate ??= authGate({ store, config: auth, secureCookies: process.env.NODE_ENV === 'production' });
    gate(req, res, (error) => {
      if (error) return next(error);
      const connection = store.auth.findConnection('github', auth.allowedGitHubUserId);
      if (!connection || signedIn(store, req.session)?.userId !== connection.userId)
        return res.sendStatus(403);
      next();
    });
  };
  app.get('/api/mcp/animation/:rollId', owner, (req, res) => {
    res
      .set('Cache-Control', 'private, no-store')
      .json({ id: artifacts.gifForRoll(String(req.params.rollId)) ?? null });
  });
  app.get('/s/:slug/animation', (req, res) => {
    const share = (app as App).store.shares.getBySlug(req.params.slug);
    res
      .set('Cache-Control', 'no-store')
      .json({ id: share ? (artifacts.gifForRoll(share.rollId) ?? null) : null });
  });
  app.get('/api/mcp/artifacts/:id.gif', (req, res, next) => {
    res.set('Cache-Control', 'private, no-store');
    const id = req.params.id;
    const found = /^gif_[a-f0-9]+$/.test(id) ? artifacts.getGif(id) : undefined;
    if (!found) return res.sendStatus(404);
    const send = () => res.type(MCP_GIF_CONTENT_TYPE).send(found.bytes);
    const { record } = found;
    // Legacy artifacts were published at creation; explicit shares stay public.
    if (
      record.access === undefined ||
      (record.rollId && (app as App).store.shares.findForRoll(record.rollId))
    )
      return send();

    const expRaw = typeof req.query.exp === 'string' ? Number(req.query.exp) : Number.NaN;
    const sig = typeof req.query.sig === 'string' ? req.query.sig : undefined;
    if (
      artifactSignSecret &&
      sig !== undefined &&
      Number.isInteger(expRaw) &&
      verifyArtifactAccess(artifactSignSecret, { id, exp: expRaw, sig })
    ) {
      return send();
    }

    // Signed-in owner session can fetch private artifacts in the browser.
    owner(req, res, (error) => (error ? next(error) : send()));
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
