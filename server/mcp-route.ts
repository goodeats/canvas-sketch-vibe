import { createHash, timingSafeEqual } from 'node:crypto';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { ReadableStream as NodeWebReadableStream } from 'node:stream/web';
import { createHttpHandler } from '@canvas-sketch-vibe/triangle-mcp/http';
import type { Express, Request, Response } from 'express';

const bearerChallenge = 'Bearer';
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

function rejectAuth(response: Response, status: 401 | 503, error: string) {
  response.status(status).set('WWW-Authenticate', bearerChallenge).json({ error });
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
    if (signal.aborted || request.destroyed) return;
    throw error;
  }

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
 * Unset `MCP_BEARER_TOKEN` fails closed (503) without crashing the app.
 * Origin and Bearer checks run before the body is read.
 */
export function mountMcp(app: Express): { close: () => Promise<void> } {
  const expected = process.env.MCP_BEARER_TOKEN;
  const extraOrigins = new Set(parseAllowedOrigins(process.env.MCP_ALLOWED_ORIGINS));
  const handler = expected ? createHttpHandler({ dbPath: process.env.ART_DB_PATH }) : undefined;

  const guard = (request: Request, response: Response, next: () => void) => {
    const origin = request.get('origin');
    if (origin !== undefined && !originAllowed(origin, request, extraOrigins)) {
      response.status(403).json({ error: 'Origin not allowed' });
      return;
    }
    if (!expected || !handler) {
      rejectAuth(response, 503, 'MCP is not configured');
      return;
    }
    next();
  };

  app.post('/mcp', guard, (request, response, next) => {
    const token = parseBearer(request.get('authorization'));
    if (!expected || !handler || token === undefined || !bearerMatches(token, expected)) {
      rejectAuth(response, 401, 'Unauthorized');
      return;
    }
    void pipeMcp(request, response, handler).catch(next);
  });

  app.all('/mcp', guard, (_request, response) => {
    response.status(405).set('Allow', 'POST').json({ error: 'Method not allowed' });
  });

  return {
    close: async () => {
      await handler?.close();
    }
  };
}
