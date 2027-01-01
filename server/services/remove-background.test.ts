import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PNG } from 'pngjs';
import { afterEach, describe, expect, it } from 'vitest';
import { removeBackgroundFromPng, resetU2netpSession } from './remove-background.js';
import {
  assertU2netpChecksum,
  defaultU2netpModelPath,
  ensureU2netpModel,
  U2NETP_MODEL_BYTES,
  U2NETP_MODEL_SHA256
} from './u2netp-model.js';

const temps: string[] = [];

afterEach(() => {
  resetU2netpSession();
  for (const dir of temps.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function solidPng(width: number, height: number, rgba: [number, number, number, number]): Buffer {
  const png = new PNG({ width, height });
  for (let i = 0; i < png.data.length; i += 4) {
    png.data[i] = rgba[0];
    png.data[i + 1] = rgba[1];
    png.data[i + 2] = rgba[2];
    png.data[i + 3] = rgba[3];
  }
  return PNG.sync.write(png, { deflateLevel: 9 });
}

/** Bright red circle on white — enough contrast for U²-NetP to prefer the circle. */
function subjectOnWhitePng(): Buffer {
  const width = 64;
  const height = 64;
  const png = new PNG({ width, height });
  const cx = 32;
  const cy = 32;
  const radius = 18;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const inside = (x - cx) ** 2 + (y - cy) ** 2 <= radius ** 2;
      png.data[i] = inside ? 220 : 255;
      png.data[i + 1] = inside ? 40 : 255;
      png.data[i + 2] = inside ? 40 : 255;
      png.data[i + 3] = 255;
    }
  }
  return PNG.sync.write(png, { deflateLevel: 9 });
}

describe('u2netp model path + checksum', () => {
  it('pins the rembg u2netp digest and prefers U2NETP_MODEL_PATH', () => {
    expect(U2NETP_MODEL_SHA256).toBe('309c8469258dda742793dce0ebea8e6dd393174f89934733ecc8b14c76f4ddd8');
    expect(U2NETP_MODEL_BYTES).toBe(4_574_861);
    expect(defaultU2netpModelPath({ U2NETP_MODEL_PATH: '/tmp/custom.onnx' })).toBe('/tmp/custom.onnx');
    expect(defaultU2netpModelPath({ DATA_DIR: '/data' })).toBe('/data/models/u2netp.onnx');
  });

  it('rejects a file whose checksum does not match', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'u2netp-bad-'));
    temps.push(dir);
    const path = join(dir, 'u2netp.onnx');
    writeFileSync(path, Buffer.from('not-a-model'));
    await expect(assertU2netpChecksum(path)).rejects.toThrow(/checksum mismatch/);
  });

  it('downloads once when missing and verifies the checksum', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'u2netp-dl-'));
    temps.push(dir);
    const path = join(dir, 'u2netp.onnx');
    const resolved = await ensureU2netpModel({ path });
    expect(resolved).toBe(path);
    await assertU2netpChecksum(path);
    expect(statSync(path).size).toBe(U2NETP_MODEL_BYTES);
    expect(readFileSync(path).byteLength).toBe(U2NETP_MODEL_BYTES);
  }, 60_000);
});

describe('removeBackgroundFromPng', () => {
  it('writes an alpha mask so background pixels become more transparent than the subject', async () => {
    const modelPath = await ensureU2netpModel();
    const input = subjectOnWhitePng();
    const out = await removeBackgroundFromPng(input, { modelPath });
    const decoded = PNG.sync.read(out);
    expect(decoded.width).toBe(64);
    expect(decoded.height).toBe(64);

    const centerAlpha = decoded.data[(32 * 64 + 32) * 4 + 3]!;
    const cornerAlpha = decoded.data[(0 * 64 + 0) * 4 + 3]!;
    expect(centerAlpha).toBeGreaterThan(cornerAlpha);
    expect(cornerAlpha).toBeLessThan(200);
  }, 60_000);

  it('keeps RGB channels for a solid frame', async () => {
    const modelPath = await ensureU2netpModel();
    const input = solidPng(32, 32, [10, 20, 30, 255]);
    const out = await removeBackgroundFromPng(input, { modelPath });
    const decoded = PNG.sync.read(out);
    expect(decoded.data[0]).toBe(10);
    expect(decoded.data[1]).toBe(20);
    expect(decoded.data[2]).toBe(30);
  }, 60_000);
});
