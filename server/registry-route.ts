import { createHash, timingSafeEqual } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Express, Request, Response } from 'express';

const bearerChallenge = 'Bearer';
const digest = (value: string) => createHash('sha256').update(value).digest();

function parseBearer(header: string | undefined): string | undefined {
  if (header === undefined) return undefined;
  const match = /^Bearer ([^\s]+)$/i.exec(header);
  return match?.[1];
}

function bearerMatches(provided: string, expected: string): boolean {
  return timingSafeEqual(digest(provided), digest(expected));
}

function rejectAuth(response: Response, error: string) {
  response.status(401).set('WWW-Authenticate', bearerChallenge).json({ error });
}

const itemNamePattern = /^[a-z0-9](?:[a-z0-9._-]*[a-z0-9])?$/;

function registryDir(projectRoot: string): string {
  return path.join(projectRoot, 'registry', 'r');
}

function resolveRegistryFile(dir: string, name: string): string | undefined {
  if (name.includes('/') || name.includes('\\') || name.includes('..')) return undefined;
  if (!itemNamePattern.test(name)) return undefined;
  const filePath = path.resolve(dir, `${name}.json`);
  if (!filePath.startsWith(`${path.resolve(dir)}${path.sep}`)) return undefined;
  return filePath;
}

/**
 * Mount private shadcn registry JSON at GET `/r/:name.json`.
 * Place after `/healthz` and `/mcp`, before the browser auth gate.
 * Unset or wrong `REGISTRY_TOKEN` fails closed with 401 JSON (CLI-friendly).
 */
export function mountRegistry(
  app: Express,
  projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
) {
  const expected = process.env.REGISTRY_TOKEN;
  const dir = registryDir(projectRoot);

  app.get('/r/:name.json', (request: Request, response: Response) => {
    if (!expected) {
      rejectAuth(response, 'Registry is not configured');
      return;
    }
    const token = parseBearer(request.get('authorization'));
    if (token === undefined || !bearerMatches(token, expected)) {
      rejectAuth(response, 'Unauthorized');
      return;
    }

    const name = request.params.name;
    if (typeof name !== 'string') {
      response.status(404).json({ error: 'Not found' });
      return;
    }
    const filePath = resolveRegistryFile(dir, name);
    if (filePath === undefined) {
      response.status(404).json({ error: 'Not found' });
      return;
    }

    let body: string;
    try {
      body = fs.readFileSync(filePath, 'utf8');
    } catch {
      response.status(404).json({ error: 'Not found' });
      return;
    }

    response.type('application/json').send(body);
  });
}
