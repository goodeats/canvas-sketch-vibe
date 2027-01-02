import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ENGINE_VERSION, parseRecipe } from '@canvas-sketch-vibe/triangle-core';
import { encodeGifBytes } from '@canvas-sketch-vibe/triangle-core/sequence';
import { Client, InMemoryTransport } from '@modelcontextprotocol/client';
import { describe, expect, it } from 'vitest';
import { openAppStore } from '../../../server/persistence/index.js';
import { decodeGifFrames } from '../../../server/services/decode-gif.js';
import { createMcpArtifactStore } from '../../../server/services/mcp-artifact-store.js';
import { createServer } from '../src/create-server.js';
import {
  ensureRetileLayerImage,
  prepareRetileRecipe,
  resolveRetileTargetLayers
} from '../src/tools/retile-gif.js';

const pixelRecipeWithoutImage = {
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

function stackedRecipe() {
  return parseRecipe({
    ...pixelRecipeWithoutImage,
    layers: [9, 27, 81].map((columns, i) => ({
      designs: {
        ...pixelRecipeWithoutImage.layers[0]!.designs,
        line: { width: 10, format: 'percent', basis: 'size' },
        palette: [i === 2 ? '#000000' : '#ffffff'],
        layout: { style: 'tessellate', columns, angle: 45 },
        fill: { basis: i ? 'none' : 'palette-random' },
        stroke: { basis: i ? 'palette-random' : 'none' }
      }
    }))
  });
}

describe('ensureRetileLayerImage', () => {
  it('injects a placeholder so pixel recipes parse without designs.image', () => {
    expect(() => parseRecipe(pixelRecipeWithoutImage)).toThrow(/designs\.image/);
    const filled = ensureRetileLayerImage(pixelRecipeWithoutImage, 0);
    const parsed = parseRecipe(filled);
    expect(parsed.layers[0]?.designs.image?.source.type).toBe('data-uri');
    expect(parsed.layers[0]?.designs.image?.source.uri.startsWith('data:image/png;base64,')).toBe(true);
  });

  it('leaves an existing designs.image alone', () => {
    const withImage = ensureRetileLayerImage(pixelRecipeWithoutImage, 0) as typeof pixelRecipeWithoutImage & {
      layers: Array<{ designs: { image: { source: { uri: string }; fit: string } } }>;
    };
    const uri = withImage.layers[0]!.designs.image.source.uri;
    withImage.layers[0]!.designs.image.fit = 'contain';
    const again = ensureRetileLayerImage(withImage, 0) as typeof withImage;
    expect(again.layers[0]?.designs.image.source.uri).toBe(uri);
    expect(again.layers[0]?.designs.image.fit).toBe('contain');
  });
});

describe('resolveRetileTargetLayers', () => {
  it('defaults to layer 0 and rejects passing both layer and layers', () => {
    expect(resolveRetileTargetLayers({})).toEqual([0]);
    expect(resolveRetileTargetLayers({ layer: 2 })).toEqual([2]);
    expect(resolveRetileTargetLayers({ layers: [0, 2] })).toEqual([0, 2]);
    expect(() => resolveRetileTargetLayers({ layer: 0, layers: [0, 1] })).toThrow(/not both/);
  });
});

describe('prepareRetileRecipe', () => {
  it.each([{ targets: [0, 1, 2] }, { targets: [2, 0] }])(
    'keeps the complete stack for $targets',
    ({ targets }) => {
      const prepared = prepareRetileRecipe(stackedRecipe(), targets);
      expect(prepared.recipe.layers).toEqual(stackedRecipe().layers);
      expect(prepared.injectLayers).toEqual(targets.length === 2 ? [0, 2] : [0, 1, 2]);
    }
  );
});

it.each(['private', 'public'])(
  'persists a %s animation and resolves its original layer indexes',
  async (visibility) => {
    const root = mkdtempSync(join(tmpdir(), 'retile-'));
    const dbPath = join(root, 'art.sqlite');
    const artifacts = createMcpArtifactStore(dbPath);
    const store = openAppStore(dbPath);
    const server = createServer({ dbPath, artifacts });
    const client = new Client({ name: 'retile-test', version: '1.0.0' });
    try {
      const [a, b] = InMemoryTransport.createLinkedPair();
      await server.connect(a);
      await client.connect(b);
      const input = await decodeGifFrames(
        Buffer.from('R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==', 'base64'),
        { maxFrames: 1, label: 'fixture' }
      );
      const frame = input.frames[0]!.png;
      const upload = artifacts.putUpload(
        encodeGifBytes({ frames: [frame, frame], delaysMs: [40, 200], loop: 0 })
      );
      const recipe = stackedRecipe();
      const result = await client.callTool({
        name: 'retile_gif',
        arguments: {
          uploadId: upload.id,
          engineVersion: ENGINE_VERSION,
          seed: 'stack',
          recipe: { ...recipe, layers: recipe.layers.map((layer) => ({ ...layer, opacity: 1 })) },
          layers: [2],
          animate: [{ path: 'layers.2.opacity', values: [0.5, 0], mode: 'loop' }],
          ...(visibility === 'public' ? { visibility } : {})
        }
      });
      expect(result.isError, JSON.stringify(result.content)).toBeFalsy();
      const data = result.structuredContent as {
        rollId: string;
        gifId: string;
        visibility: string;
        shareUrls?: unknown;
      };
      expect(data.visibility).toBe(visibility);
      expect(Boolean(data.shareUrls)).toBe(visibility === 'public');
      expect(Boolean(store.shares.findForRoll(data.rollId))).toBe(visibility === 'public');
      const reopened = createMcpArtifactStore(dbPath);
      expect(reopened.gifForRoll(data.rollId)).toBe(data.gifId);
      const decoded = await decodeGifFrames(reopened.getGif(data.gifId)!.bytes, {
        maxFrames: 2,
        label: 'result'
      });
      expect(decoded.frames.map((frame) => frame.delayMs)).toEqual([40, 200]);
      expect(decoded.frames[0]?.png).not.toEqual(decoded.frames[1]?.png);
      const scene = store.getRollScene(data.rollId);
      expect(scene?.layers?.map((layer) => layer.opacity)).toEqual([1, 1, 0.5]);
    } finally {
      await client.close();
      await server.close();
      store.close();
      rmSync(root, { recursive: true, force: true });
    }
  }
);
