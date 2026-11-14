import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import express from 'express';
import { afterEach, describe, it } from 'vitest';
import { clientAssets } from './client-static.js';

describe('client assets', () => {
  const dirs: string[] = [];
  const servers: Server[] = [];

  afterEach(() => {
    for (const server of servers) server.close();
    servers.length = 0;
    for (const dir of dirs) rmSync(dir, { recursive: true, force: true });
    dirs.length = 0;
  });

  it('sends /sw.js with Cache-Control no-cache and keeps the longer cache on other files', async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'client-static-'));
    dirs.push(dir);
    mkdirSync(path.join(dir, 'assets'));
    writeFileSync(path.join(dir, 'sw.js'), 'const CACHE = "traingles-shell-v1";\n');
    writeFileSync(path.join(dir, 'offline.html'), '<html></html>\n');
    writeFileSync(path.join(dir, 'assets', 'app.js'), 'export {};\n');

    const app = express();
    app.use(clientAssets(dir));
    const server = createServer(app);
    servers.push(server);
    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => resolve());
    });
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

    const worker = await fetch(`${base}/sw.js`);
    assert.equal(worker.status, 200);
    assert.equal(worker.headers.get('cache-control'), 'no-cache');

    const page = await fetch(`${base}/offline.html`);
    assert.equal(page.status, 200);
    assert.equal(page.headers.get('cache-control'), 'public, max-age=3600');

    const asset = await fetch(`${base}/assets/app.js`);
    assert.equal(asset.status, 200);
    assert.match(asset.headers.get('cache-control') ?? '', /immutable/);
    assert.match(asset.headers.get('cache-control') ?? '', /max-age=31536000/);
  });
});
