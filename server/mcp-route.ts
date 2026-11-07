import { createHash, timingSafeEqual } from 'node:crypto';
import { createHttpHandler } from '@canvas-sketch-vibe/triangle-mcp/http';
import { validateOriginHeader } from '@modelcontextprotocol/server';
import express, { type Express, type Request, type Response } from 'express';

const bearerChallenge = 'Bearer';
const digest = (value: string) => createHash('sha256').update(value).digest();

function parseBearer(header: string | undefined): string | undefined {
  if (header === undefined) return undefined;
  const match = /^Bearer[ \t]+(\S+)/i.exec(header);
  return match?.[1];
}

function bearerMatches(provided: string, expected: string): boolean {
  return timingSafeEqual(digest(provided), digest(expected));
}

function rejectAuth(response: Response, status: 401 | 503, error: string) {
  response.status(status).set('WWW-Authenticate', bearerChallenge).json({ error });
}

/** Hostnames from `MCP_ALLOWED_ORIGINS` (comma-separated origins or hostnames). */
function parseAllowedOriginHostnames(value: string | undefined): string[] {
  if (!value) return [];
  const hosts: string[] = [];
  for (const part of value.split(',')) {
    const item = part.trim();
    if (!item) continue;
    try {
      hosts.push(new URL(item).hostname);
    } catch {
      hosts.push(item);
    }
  }
  return hosts;
}

function originAllowlist(hostname: string, extra: string[]): string[] {
  const hosts = new Set<string>(extra);
  hosts.add(hostname);
  if (hostname.includes(':') && !hostname.startsWith('[')) hosts.add(`[${hostname}]`);
  if (hostname.startsWith('[') && hostname.endsWith(']')) hosts.add(hostname.slice(1, -1));
  return [...hosts];
}

const hopByHop = new Set(['connection', 'keep-alive', 'transfer-encoding', 'content-length']);

async function pipeMcp(request: Request, response: Response, handler: ReturnType<typeof createHttpHandler>) {
  const url = `${request.protocol}://${request.get('host') ?? '127.0.0.1'}${request.originalUrl}`;
  const headers = new Headers();
  for (const [key, value] of Object.entries(request.headers)) {
    if (value === undefined || hopByHop.has(key)) continue;
    headers.set(key, Array.isArray(value) ? value.join(', ') : value);
  }
  const webRequest = new Request(url, {
    method: request.method,
    headers,
    body: JSON.stringify(request.body ?? null)
  });
  const mcpResponse = await handler.fetch(webRequest, { parsedBody: request.body });
  response.status(mcpResponse.status);
  mcpResponse.headers.forEach((value, key) => {
    if (!hopByHop.has(key)) response.setHeader(key, value);
  });
  response.send(Buffer.from(await mcpResponse.arrayBuffer()));
}

/**
 * Mount stateless Streamable HTTP MCP at POST `/mcp`, in front of the PIN gate.
 * Unset `MCP_BEARER_TOKEN` fails closed (503) without crashing the app.
 */
export function mountMcp(app: Express): void {
  const expected = process.env.MCP_BEARER_TOKEN;
  const extraOrigins = parseAllowedOriginHostnames(process.env.MCP_ALLOWED_ORIGINS);
  const handler = expected ? createHttpHandler({ dbPath: process.env.ART_DB_PATH }) : undefined;

  const guard = (request: Request, response: Response, next: () => void) => {
    const origin = request.get('origin');
    if (origin !== undefined) {
      const result = validateOriginHeader(origin, originAllowlist(request.hostname, extraOrigins));
      if (!result.ok) {
        response.status(403).json({ error: result.message });
        return;
      }
    }
    if (!expected || !handler) {
      rejectAuth(response, 503, 'MCP is not configured');
      return;
    }
    next();
  };

  app.post('/mcp', guard, express.json({ limit: '4mb' }), (request, response, next) => {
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
}
