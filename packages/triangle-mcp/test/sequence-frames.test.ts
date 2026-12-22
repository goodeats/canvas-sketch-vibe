import { createHash, randomFillSync } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseRecipe } from '@canvas-sketch-vibe/triangle-core';
import {
  HOSTED_SEQUENCE_FRAME_CAP,
  HOSTED_SEQUENCE_FRAME_MAX_BYTES,
  HOSTED_SEQUENCE_OUTPUT_MAX_BYTES,
  HOSTED_SEQUENCE_TOTAL_MAX_BYTES,
  runSequenceFromFrames
} from '@canvas-sketch-vibe/triangle-core/sequence';
import jpeg from 'jpeg-js';
import { PNG } from 'pngjs';
import { describe, expect, it, vi } from 'vitest';
import {
  jpegToPngBytes,
  normalizeSourceFrameBytes,
  resolveSequenceFrames,
  SequenceFrameError
} from '../src/resolve-sequence-frames.js';
import { isBlockedIp, SafeFetchError, safeHttpsFetch } from '../src/safe-https-fetch.js';

// Serve https frames from memory so the 48-URL case never touches the network; every other URL
// still goes through the real SSRF-safe fetch so its guard tests keep their meaning.
const urlFrameFixtures = vi.hoisted(() => new Map<string, Buffer>());

vi.mock('../src/safe-https-fetch.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/safe-https-fetch.js')>();
  return {
    ...actual,
    safeHttpsFetch: async (
      url: string,
      options: { maxBytes: number; label?: string; signal?: AbortSignal }
    ) => {
      if (options.signal?.aborted) {
        throw options.signal.reason instanceof Error
          ? options.signal.reason
          : new DOMException('This operation was aborted', 'AbortError');
      }
      const fixture = urlFrameFixtures.get(url);
      if (fixture === undefined) return actual.safeHttpsFetch(url, options);
      if (fixture.byteLength > options.maxBytes) {
        throw new actual.SafeFetchError(
          `triangle sequence: ${options.label ?? 'frame'} exceeds ${options.maxBytes} byte limit`
        );
      }
      return fixture;
    }
  };
});

const sha256 = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');
const goldenPath = join(import.meta.dirname, '__goldens__', 'sequence-2frame.sha256');

function solidPng(width: number, height: number, rgba: readonly [number, number, number, number]): Buffer {
  const png = new PNG({ width, height });
  for (let index = 0; index < width * height; index += 1) {
    const offset = index * 4;
    png.data[offset] = rgba[0];
    png.data[offset + 1] = rgba[1];
    png.data[offset + 2] = rgba[2];
    png.data[offset + 3] = rgba[3];
  }
  return PNG.sync.write(png, { deflateLevel: 9 });
}

function solidJpeg(width: number, height: number, rgb: readonly [number, number, number]): Buffer {
  const data = Buffer.alloc(width * height * 4);
  for (let index = 0; index < width * height; index += 1) {
    const offset = index * 4;
    data[offset] = rgb[0];
    data[offset + 1] = rgb[1];
    data[offset + 2] = rgb[2];
    data[offset + 3] = 255;
  }
  return jpeg.encode({ data, width, height }, 90).data;
}

function pixelRecipe() {
  return {
    schemaVersion: 1,
    name: 'mcp-sequence-pixel',
    canvas: { width: 32, height: 32, background: '#111111' },
    layers: [
      {
        designs: {
          layout: { style: 'random', count: 4 },
          size: { min: 20, max: 20, format: 'percent', basis: 'canvas-width' },
          palette: ['#000000'],
          fill: { basis: 'pixel' },
          stroke: { basis: 'none' },
          rotate: { basis: 'defined', value: 0 },
          image: {
            source: {
              type: 'data-uri',
              uri: `data:image/png;base64,${solidPng(8, 8, [0, 0, 0, 255]).toString('base64')}`
            },
            fit: 'fill'
          }
        }
      }
    ]
  };
}

function retryRecipe() {
  const base = pixelRecipe();
  const [layer] = base.layers;
  if (!layer) throw new Error('pixel recipe missing layer');
  return {
    ...base,
    layers: [
      {
        designs: {
          ...layer.designs,
          placement: {
            when: { match: { type: 'color', color: '#ffffff', tolerance: 0.02 } },
            action: 'retry',
            maxAttempts: 2
          }
        }
      }
    ]
  };
}

describe('hosted sequence frame resolution', () => {
  it('accepts base64 PNG and data URIs under the caps', async () => {
    const png = solidPng(4, 4, [10, 20, 30, 255]);
    const frames = await resolveSequenceFrames([
      png.toString('base64'),
      `data:image/png;base64,${png.toString('base64')}`
    ]);
    expect(frames).toHaveLength(2);
    expect(frames[0]?.sourceFrameHash).toBe(sha256(png));
    expect(frames[1]?.bytes.subarray(0, 8).equals(png.subarray(0, 8))).toBe(true);
  });

  it('accepts JPEG and hashes the original JPEG bytes', async () => {
    const jpegBytes = solidJpeg(4, 4, [200, 10, 10]);
    const frames = await resolveSequenceFrames([jpegBytes.toString('base64')]);
    expect(frames[0]?.sourceFrameHash).toBe(sha256(jpegBytes));
    expect(normalizeSourceFrameBytes(jpegBytes, 'frame 0').subarray(0, 8)).toEqual(
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    );
    expect(jpegToPngBytes(jpegBytes, 'frame 0').length).toBeGreaterThan(0);
  });

  it('rejects more than the hosted frame cap', async () => {
    const png = solidPng(1, 1, [0, 0, 0, 255]).toString('base64');
    const frames = Array.from({ length: HOSTED_SEQUENCE_FRAME_CAP + 1 }, () => png);
    await expect(resolveSequenceFrames(frames)).rejects.toBeInstanceOf(SequenceFrameError);
    await expect(resolveSequenceFrames(frames)).rejects.toThrow(
      `at most ${HOSTED_SEQUENCE_FRAME_CAP} frames`
    );
  });

  it('rejects a single frame over the per-frame byte cap', async () => {
    const huge = Buffer.alloc(HOSTED_SEQUENCE_FRAME_MAX_BYTES + 1, 1);
    await expect(resolveSequenceFrames([huge.toString('base64')])).rejects.toThrow('per-frame limit');
  });

  it('rejects when the total decoded byte cap is exceeded', async () => {
    const png = new PNG({ width: 700, height: 700 });
    randomFillSync(png.data);
    const chunk = PNG.sync.write(png, { deflateLevel: 0 });
    expect(chunk.byteLength).toBeGreaterThan(HOSTED_SEQUENCE_TOTAL_MAX_BYTES / HOSTED_SEQUENCE_FRAME_CAP);
    expect(chunk.byteLength).toBeLessThanOrEqual(HOSTED_SEQUENCE_FRAME_MAX_BYTES);
    const count = Math.floor(HOSTED_SEQUENCE_TOTAL_MAX_BYTES / chunk.byteLength) + 1;
    expect(count).toBeLessThanOrEqual(HOSTED_SEQUENCE_FRAME_CAP);
    const frames = Array.from({ length: count }, () => chunk.toString('base64'));
    await expect(resolveSequenceFrames(frames)).rejects.toThrow('total limit');
  });

  it('accepts 48 https URL frames within the per-frame, total, and output budgets', async () => {
    const png = new PNG({ width: 300, height: 300 });
    randomFillSync(png.data);
    const bytes = PNG.sync.write(png, { deflateLevel: 0 });
    expect(bytes.byteLength).toBeLessThanOrEqual(HOSTED_SEQUENCE_FRAME_MAX_BYTES);
    expect(bytes.byteLength * HOSTED_SEQUENCE_FRAME_CAP).toBeLessThanOrEqual(HOSTED_SEQUENCE_TOTAL_MAX_BYTES);

    const urls = Array.from(
      { length: HOSTED_SEQUENCE_FRAME_CAP },
      (_, index) => `https://frames.example/frame-${index}.png`
    );
    for (const url of urls) urlFrameFixtures.set(url, bytes);

    try {
      const sources = await resolveSequenceFrames(urls);
      expect(sources).toHaveLength(HOSTED_SEQUENCE_FRAME_CAP);
      expect(new Set(sources.map((source) => source.sourceFrameHash))).toEqual(new Set([sha256(bytes)]));

      const rendered = runSequenceFromFrames({
        frames: sources,
        recipe: parseRecipe(pixelRecipe()),
        seed: 'sequence-mcp-48-urls',
        engineVersion: '2.1.0',
        layer: 0,
        fps: 12,
        input: 'inline',
        sourceFrameCount: sources.length,
        truncated: false,
        maxOutputBytes: HOSTED_SEQUENCE_OUTPUT_MAX_BYTES
      });
      expect(rendered.manifest.frames).toHaveLength(HOSTED_SEQUENCE_FRAME_CAP);
      const outputBytes = rendered.framePngs.reduce((sum, frame) => sum + frame.byteLength, 0);
      expect(outputBytes).toBeLessThanOrEqual(HOSTED_SEQUENCE_OUTPUT_MAX_BYTES);
    } finally {
      for (const url of urls) urlFrameFixtures.delete(url);
    }
  });

  it('rejects http URLs', async () => {
    await expect(resolveSequenceFrames(['http://example.com/a.png'])).rejects.toThrow('must use https');
  });
});

describe('safe https fetch guards', () => {
  it('blocks private and loopback addresses', () => {
    expect(isBlockedIp('127.0.0.1')).toBe(true);
    expect(isBlockedIp('10.0.0.1')).toBe(true);
    expect(isBlockedIp('192.168.1.1')).toBe(true);
    expect(isBlockedIp('169.254.1.1')).toBe(true);
    expect(isBlockedIp('::1')).toBe(true);
    expect(isBlockedIp('8.8.8.8')).toBe(false);
  });

  it('rejects https URLs that resolve to loopback', async () => {
    await expect(
      safeHttpsFetch('https://127.0.0.1/', { maxBytes: 1024, label: 'frame 0' })
    ).rejects.toBeInstanceOf(SafeFetchError);
  });
});

describe('sequence retry refusal and determinism', () => {
  it('refuses placement.action retry with the CLI message', () => {
    const png = solidPng(8, 8, [255, 0, 0, 255]);
    expect(() =>
      runSequenceFromFrames({
        frames: [{ bytes: png, label: 'frame 0' }],
        recipe: parseRecipe(retryRecipe()),
        seed: 'lock',
        engineVersion: '2.1.0',
        layer: 0,
        fps: 12,
        input: 'inline',
        sourceFrameCount: 1,
        truncated: false
      })
    ).toThrow(/placement action "retry" on layer 0 is not stable across frames/);
  });

  it('is byte-identical across two runs and matches the golden hashes', async () => {
    const a = solidPng(8, 8, [255, 0, 0, 255]);
    const b = solidPng(8, 8, [0, 255, 0, 255]);
    const sources = await resolveSequenceFrames([a.toString('base64'), b.toString('base64')]);
    const recipe = parseRecipe(pixelRecipe());
    const run = () =>
      runSequenceFromFrames({
        frames: sources,
        recipe,
        seed: 'sequence-mcp-golden',
        engineVersion: '2.1.0',
        layer: 0,
        fps: 12,
        input: 'inline',
        sourceFrameCount: 2,
        truncated: false
      });
    const first = run();
    const second = run();
    expect(first.manifest).toEqual(second.manifest);
    expect(first.framePngs.map((frame) => sha256(frame))).toEqual(
      second.framePngs.map((frame) => sha256(frame))
    );
    expect(first.manifest.frames.map((frame) => frame.sourceFrameHash)).toEqual([sha256(a), sha256(b)]);
    expect(first.manifest.input).toBe('inline');

    const digest = [
      sha256(Buffer.from(JSON.stringify(first.manifest))),
      ...first.framePngs.map((frame) => sha256(frame))
    ].join('\n');
    const expected = readFileSync(goldenPath, 'utf8').trim();
    expect(digest).toBe(expected);
  });
});
