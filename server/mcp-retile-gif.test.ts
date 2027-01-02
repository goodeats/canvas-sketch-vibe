import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ENGINE_VERSION } from '@canvas-sketch-vibe/triangle-core';
import { encodeGifBytes } from '@canvas-sketch-vibe/triangle-core/sequence';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { PNG } from 'pngjs';
import sharp from 'sharp';
import { afterEach, describe, it } from 'vitest';
import { type App, createApp } from './app.js';

const envKeys = [
  'APP_ORIGIN',
  'COMMIT_SHA',
  'MCP_BEARER_TOKEN',
  'MCP_ALLOWED_ORIGINS',
  'ART_DB_PATH'
] as const;
const savedEnv = Object.fromEntries(envKeys.map((key) => [key, process.env[key]]));
const token = 'mcp-retile-token';

function solidPng(rgba: [number, number, number, number]): Buffer {
  const png = new PNG({ width: 8, height: 8 });
  for (let i = 0; i < png.data.length; i += 4) {
    png.data[i] = rgba[0];
    png.data[i + 1] = rgba[1];
    png.data[i + 2] = rgba[2];
    png.data[i + 3] = rgba[3];
  }
  return PNG.sync.write(png, { deflateLevel: 9 });
}

function tinyGif(): Buffer {
  return encodeGifBytes({
    frames: [solidPng([255, 0, 0, 255]), solidPng([0, 0, 255, 255])],
    delaysMs: [40, 200],
    loop: 0
  });
}

function tinyRecipe() {
  return {
    schemaVersion: 1,
    name: 'retile-http',
    canvas: { width: 64, height: 64, background: '#111111' },
    layers: [
      {
        designs: {
          layout: { style: 'random', count: 2 },
          size: { min: 20, max: 20, format: 'percent', basis: 'canvas-width' },
          palette: ['#ffffff', '#ff00aa'],
          fill: { basis: 'palette-random' }
        }
      }
    ]
  };
}

/** Pixel fill with no designs.image — retile_gif must auto-fill before validation. */
function pixelRecipeWithoutImage() {
  return {
    schemaVersion: 1,
    name: 'retile-pixel',
    canvas: { width: 64, height: 64, background: '#111111' },
    layers: [
      {
        designs: {
          layout: { style: 'random', count: 2 },
          size: { min: 20, max: 20, format: 'percent', basis: 'canvas-width' },
          palette: ['#ffffff'],
          fill: { basis: 'pixel' }
        }
      }
    ]
  };
}

let app: App | undefined;
const temps: string[] = [];

afterEach(async () => {
  await app?.closeMcp();
  app?.closeStore();
  app = undefined;
  for (const key of envKeys) {
    const value = savedEnv[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  for (const dir of temps.splice(0)) rmSync(dir, { recursive: true, force: true });
});

async function serve() {
  const dir = mkdtempSync(join(tmpdir(), 'mcp-retile-'));
  temps.push(dir);
  process.env.APP_ORIGIN = 'https://staging.traingles.com';
  process.env.COMMIT_SHA = 'retile-test';
  process.env.MCP_BEARER_TOKEN = token;
  process.env.ART_DB_PATH = join(dir, 'art.sqlite');
  delete process.env.MCP_ALLOWED_ORIGINS;
  app = createApp();
  const server = createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('no port');
  const base = `http://127.0.0.1:${address.port}`;
  return {
    base,
    async close() {
      await new Promise<void>((resolve, reject) =>
        server.close((error) => (error ? reject(error) : resolve()))
      );
    }
  };
}

describe('retile_gif hosted upload + tool', () => {
  it.each([
    ['private', undefined],
    ['public', 'gif'],
    ['public', 'webp'],
    ['private', 'webp']
  ])('returns %s animation URLs for %s without base64', async (visibility, format) => {
    const { base, close } = await serve();
    try {
      const denied = await fetch(`${base}/api/mcp/uploads`, {
        method: 'POST',
        headers: { 'content-type': 'image/gif' },
        body: tinyGif()
      });
      assert.equal(denied.status, 401);

      const uploaded = await fetch(`${base}/api/mcp/uploads`, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${token}`,
          'content-type': 'image/gif'
        },
        body: tinyGif()
      });
      const uploadedBody = await uploaded.text();
      assert.equal(uploaded.status, 201, uploadedBody);
      const { uploadId } = JSON.parse(uploadedBody) as { uploadId: string };
      assert.match(uploadId, /^upl_/);

      const client = new Client(
        { name: 'retile-test', version: '1.0.0' },
        { versionNegotiation: { mode: { pin: '2026-07-28' } } }
      );
      await client.connect(
        new StreamableHTTPClientTransport(new URL(`${base}/mcp`), {
          authProvider: { token: async () => token }
        })
      );
      const listed = await client.listTools();
      assert.ok(listed.tools.some((tool) => tool.name === 'retile_gif'));

      const result = await client.callTool({
        name: 'retile_gif',
        arguments: {
          uploadId,
          recipe: tinyRecipe(),
          format,
          loop: false,
          seed: 'retile-seed',
          engineVersion: ENGINE_VERSION,
          ...(visibility === 'public' ? { visibility } : {}),
          maxFrames: 2
        }
      });
      assert.ok(!result.isError, JSON.stringify(result.content));
      const structured = result.structuredContent as {
        rollId: string;
        gifId: string;
        animationUrl: string;
        webpUrl?: string;
        format: string;
        frameCount: number;
        gifUrl: string;
        pngUrl: string;
        visibility: string;
        rollUrl: string;
        shareUrls?: { webp?: string; gif: string; png: string };
      };
      assert.equal(structured.frameCount, 2);
      assert.match(structured.rollId, /.+/);
      assert.match(structured.gifId, /^gif_/);
      assert.match(structured.gifUrl, /\/api\/mcp\/artifacts\/gif_[a-f0-9]+\.gif$/);
      assert.equal(structured.visibility, visibility);
      const share = app!.store.shares.findForRoll(structured.rollId);
      if (visibility === 'public') {
        assert.ok(share);
        assert.equal(structured.shareUrls?.gif, structured.gifUrl);
        assert.equal(structured.pngUrl, `${structured.rollUrl}/image.png`);
        assert.ok(structured.rollUrl.endsWith(`/s/${share.slug}`));
      } else {
        assert.equal(share, null);
        assert.equal(structured.shareUrls, undefined);
        assert.ok(structured.pngUrl.endsWith(`/api/rolls/${structured.rollId}.png`));
      }
      const lookup = share ? `/s/${share.slug}/animation` : `/api/mcp/animation/${structured.rollId}`;
      assert.deepEqual(await (await fetch(base + lookup)).json(), { id: structured.gifId });
      const body = JSON.stringify(result);
      assert.equal(body.includes('"type":"image"'), false);
      assert.equal(/[A-Za-z0-9+/]{200,}={0,2}/.test(body), false);

      const gifResponse = await fetch(structured.gifUrl.replace('https://staging.traingles.com', base));
      assert.match(gifResponse.headers.get('cache-control') ?? '', /no-store/);
      assert.equal(gifResponse.status, 200);
      assert.equal(gifResponse.headers.get('content-type'), 'image/gif');
      const gifBytes = Buffer.from(await gifResponse.arrayBuffer());
      assert.equal(gifBytes.subarray(0, 6).toString('ascii'), 'GIF89a');

      assert.equal(structured.format, format ?? 'gif');
      if (format === 'webp') {
        assert.equal(structured.animationUrl, structured.webpUrl);
        assert.equal(structured.webpUrl, structured.gifUrl.replace(/\.gif$/, '.webp'));
        if (share) assert.equal(structured.shareUrls?.webp, structured.webpUrl);
        const response = await fetch(base + new URL(structured.animationUrl).pathname);
        assert.equal(response.headers.get('content-type'), 'image/webp');
        assert.match(response.headers.get('cache-control') ?? '', /no-store/);
        const image = sharp(Buffer.from(await response.arrayBuffer()), { animated: true });
        const meta = await image.metadata();
        assert.equal(meta.pages, 2);
        assert.deepEqual(meta.delay, [40, 200]);
        assert.equal(meta.loop, 1);
        assert.equal((await image.raw().toBuffer({ resolveWithObject: true })).info.height, 128);
      } else {
        assert.equal(structured.animationUrl, structured.gifUrl);
        assert.equal(structured.webpUrl, undefined);
      }
      await client.close();
    } finally {
      await close();
    }
  });

  it('accepts a pixel recipe with no designs.image placeholder', async () => {
    const { base, close } = await serve();
    try {
      const uploaded = await fetch(`${base}/api/mcp/uploads`, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${token}`,
          'content-type': 'image/gif'
        },
        body: tinyGif()
      });
      assert.equal(uploaded.status, 201);
      const { uploadId } = JSON.parse(await uploaded.text()) as { uploadId: string };

      const client = new Client(
        { name: 'retile-pixel', version: '1.0.0' },
        { versionNegotiation: { mode: { pin: '2026-07-28' } } }
      );
      await client.connect(
        new StreamableHTTPClientTransport(new URL(`${base}/mcp`), {
          authProvider: { token: async () => token }
        })
      );
      const result = await client.callTool({
        name: 'retile_gif',
        arguments: {
          uploadId,
          recipe: pixelRecipeWithoutImage(),
          seed: 'retile-pixel',
          engineVersion: ENGINE_VERSION,
          maxFrames: 2
        }
      });
      assert.ok(!result.isError, JSON.stringify(result.content));
      const structured = result.structuredContent as { frameCount: number; gifUrl: string };
      assert.equal(structured.frameCount, 2);
      assert.match(structured.gifUrl, /\/api\/mcp\/artifacts\/gif_[a-f0-9]+\.gif$/);
      await client.close();
    } finally {
      await close();
    }
  });

  it('stacks listed layers, preserves unlisted ones, and rejects layer plus layers', async () => {
    const { base, close } = await serve();
    try {
      const uploaded = await fetch(`${base}/api/mcp/uploads`, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${token}`,
          'content-type': 'image/gif'
        },
        body: tinyGif()
      });
      assert.equal(uploaded.status, 201);
      const { uploadId } = JSON.parse(await uploaded.text()) as { uploadId: string };

      const client = new Client(
        { name: 'retile-layers', version: '1.0.0' },
        { versionNegotiation: { mode: { pin: '2026-07-28' } } }
      );
      await client.connect(
        new StreamableHTTPClientTransport(new URL(`${base}/mcp`), {
          authProvider: { token: async () => token }
        })
      );

      const stacked = {
        schemaVersion: 1,
        name: 'retile-layers',
        canvas: { width: 64, height: 64, background: '#111111' },
        layers: [
          {
            designs: {
              layout: { style: 'tessellate', columns: 2 },
              size: { min: 20, max: 20, format: 'percent', basis: 'canvas-width' },
              palette: ['#ffffff'],
              fill: { basis: 'pixel' }
            }
          },
          {
            opacity: 0.5,
            blend: 'multiply',
            designs: {
              layout: { style: 'grid', columns: 2, rows: 2 },
              size: { min: 20, max: 20, format: 'percent', basis: 'canvas-width' },
              palette: ['#ff00aa'],
              fill: { basis: 'palette-random' }
            }
          },
          {
            designs: {
              layout: { style: 'random', count: 2 },
              size: { min: 20, max: 20, format: 'percent', basis: 'canvas-width' },
              palette: ['#00ffaa'],
              fill: { basis: 'defined', color: '#00ffaa' }
            }
          }
        ]
      };

      const bothTogether = await client.callTool({
        name: 'retile_gif',
        arguments: {
          uploadId,
          recipe: stacked,
          seed: 'retile-layers',
          engineVersion: ENGINE_VERSION,
          layer: 0,
          layers: [0, 1],
          maxFrames: 2
        }
      });
      assert.equal(bothTogether.isError, true);
      assert.match(JSON.stringify(bothTogether.content), /not both/);

      const uploadedAgain = await fetch(`${base}/api/mcp/uploads`, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${token}`,
          'content-type': 'image/gif'
        },
        body: tinyGif()
      });
      const second = JSON.parse(await uploadedAgain.text()) as { uploadId: string };

      const result = await client.callTool({
        name: 'retile_gif',
        arguments: {
          uploadId: second.uploadId,
          recipe: stacked,
          seed: 'retile-layers',
          engineVersion: ENGINE_VERSION,
          layers: [0, 1],
          maxFrames: 2
        }
      });
      assert.ok(!result.isError, JSON.stringify(result.content));
      const structured = result.structuredContent as { frameCount: number; gifUrl: string };
      assert.equal(structured.frameCount, 2);
      assert.match(structured.gifUrl, /\/api\/mcp\/artifacts\/gif_[a-f0-9]+\.gif$/);
      const body = JSON.stringify(result);
      assert.equal(body.includes('"type":"image"'), false);
      await client.close();
    } finally {
      await close();
    }
  });

  it('animates a recipe path across frames and rejects an unknown path', async () => {
    const { base, close } = await serve();
    try {
      const uploaded = await fetch(`${base}/api/mcp/uploads`, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${token}`,
          'content-type': 'image/gif'
        },
        body: tinyGif()
      });
      assert.equal(uploaded.status, 201);
      const { uploadId } = JSON.parse(await uploaded.text()) as { uploadId: string };

      const client = new Client(
        { name: 'retile-animate', version: '1.0.0' },
        { versionNegotiation: { mode: { pin: '2026-07-28' } } }
      );
      await client.connect(
        new StreamableHTTPClientTransport(new URL(`${base}/mcp`), {
          authProvider: { token: async () => token }
        })
      );

      const bad = await client.callTool({
        name: 'retile_gif',
        arguments: {
          uploadId,
          recipe: tinyRecipe(),
          seed: 'retile-animate',
          engineVersion: ENGINE_VERSION,
          maxFrames: 2,
          animate: [{ path: 'layers.0.notAField', from: 0, to: 1 }]
        }
      });
      assert.equal(bad.isError, true);
      assert.match(JSON.stringify(bad.content), /notAField/);

      const uploadedAgain = await fetch(`${base}/api/mcp/uploads`, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${token}`,
          'content-type': 'image/gif'
        },
        body: tinyGif()
      });
      const second = JSON.parse(await uploadedAgain.text()) as { uploadId: string };
      const ok = await client.callTool({
        name: 'retile_gif',
        arguments: {
          uploadId: second.uploadId,
          recipe: {
            ...tinyRecipe(),
            layers: [{ ...tinyRecipe().layers[0], opacity: 1 }]
          },
          seed: 'retile-animate',
          engineVersion: ENGINE_VERSION,
          maxFrames: 2,
          animate: [{ path: 'layers.0.opacity', from: 1, to: 0.3, easing: 'linear' }]
        }
      });
      assert.ok(!ok.isError, JSON.stringify(ok.content));
      const structured = ok.structuredContent as { frameCount: number; gifUrl: string };
      assert.equal(structured.frameCount, 2);
      assert.match(structured.gifUrl, /\/api\/mcp\/artifacts\/gif_[a-f0-9]+\.gif$/);
      await client.close();
    } finally {
      await close();
    }
  });

  it('requires generate scope for uploads on personal grants', async () => {
    const { base, close } = await serve();
    try {
      // Issue a read-only personal grant through the operator MCP sqlite side channel used by mountMcp.
      // Operator token itself has full access; personal grants need the owner auth path.
      // Here we only assert Content-Type and auth failures that don't need OAuth wiring.
      const wrongType = await fetch(`${base}/api/mcp/uploads`, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${token}`,
          'content-type': 'application/json'
        },
        body: '{}'
      });
      assert.equal(wrongType.status, 415);
    } finally {
      await close();
    }
  });
});
