import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { RECIPE_PNG_MAX_BYTES, RECIPE_PNG_MAX_EDGE } from '../../shared/photo/index.js';
import { ValidationError } from '../errors.js';
import { normalizePhotoToPng, pngBufferToDataUri } from './normalize-photo-service.js';

const fixtures = path.join(path.dirname(fileURLToPath(import.meta.url)), '../test/fixtures/photos');

async function jpegBytes(width: number, height: number, quality = 90): Promise<Buffer> {
  return sharp({
    create: {
      width,
      height,
      channels: 3,
      background: { r: 220, g: 40, b: 60 }
    }
  })
    .jpeg({ quality })
    .toBuffer();
}

async function webpBytes(width: number, height: number): Promise<Buffer> {
  return sharp({
    create: {
      width,
      height,
      channels: 3,
      background: { r: 40, g: 120, b: 220 }
    }
  })
    .webp({ quality: 90 })
    .toBuffer();
}

async function oversizedPng(): Promise<Buffer> {
  // A noisy large PNG exceeds the recipe decoded-byte cap before edge shrink alone.
  const width = 1600;
  const height = 1200;
  const raw = Buffer.alloc(width * height * 3);
  for (let i = 0; i < raw.length; i += 1) {
    raw[i] = (i * 37) & 0xff;
  }
  return sharp(raw, { raw: { width, height, channels: 3 } })
    .png({ compressionLevel: 0 })
    .toBuffer();
}

describe('normalizePhotoToPng', () => {
  it('converts JPEG to a recipe-sized PNG', async () => {
    const source = await jpegBytes(1800, 1200);
    expect(source.byteLength).toBeGreaterThan(10_000);
    const result = await normalizePhotoToPng(source, {
      fileName: 'phone.jpg',
      mimeType: 'image/jpeg'
    });
    expect(result.png.byteLength).toBeLessThanOrEqual(RECIPE_PNG_MAX_BYTES);
    expect(Math.max(result.width, result.height)).toBeLessThanOrEqual(RECIPE_PNG_MAX_EDGE);
    const meta = await sharp(result.png).metadata();
    expect(meta.format).toBe('png');
    expect(meta.width).toBe(result.width);
    expect(meta.height).toBe(result.height);
    expect(pngBufferToDataUri(result.png).startsWith('data:image/png;base64,')).toBe(true);
  });

  it('converts WebP to a recipe-sized PNG', async () => {
    const source = await webpBytes(1400, 1400);
    const result = await normalizePhotoToPng(source, {
      fileName: 'shot.webp',
      mimeType: 'image/webp'
    });
    expect(result.png.byteLength).toBeLessThanOrEqual(RECIPE_PNG_MAX_BYTES);
    expect(Math.max(result.width, result.height)).toBeLessThanOrEqual(RECIPE_PNG_MAX_EDGE);
  });

  it('downscales an oversized PNG to <= 512 KiB', async () => {
    const source = await oversizedPng();
    expect(source.byteLength).toBeGreaterThan(RECIPE_PNG_MAX_BYTES);
    const result = await normalizePhotoToPng(source, {
      fileName: 'big.png',
      mimeType: 'image/png'
    });
    expect(result.png.byteLength).toBeLessThanOrEqual(RECIPE_PNG_MAX_BYTES);
    expect(Math.max(result.width, result.height)).toBeLessThanOrEqual(RECIPE_PNG_MAX_EDGE);
  });

  it('decodes HEIC with an empty MIME type from the .heic extension', async () => {
    const source = readFileSync(path.join(fixtures, 'sample.heic'));
    const result = await normalizePhotoToPng(source, {
      fileName: 'IMG_0001.heic',
      mimeType: ''
    });
    expect(result.png.byteLength).toBeLessThanOrEqual(RECIPE_PNG_MAX_BYTES);
    expect(Math.max(result.width, result.height)).toBeLessThanOrEqual(RECIPE_PNG_MAX_EDGE);
    expect(result.width).toBeGreaterThan(0);
    expect(result.height).toBeGreaterThan(0);
  });

  it('rejects unsupported files before decode', async () => {
    await expect(
      normalizePhotoToPng(Buffer.from('not-an-image'), {
        fileName: 'notes.gif',
        mimeType: 'image/gif'
      })
    ).rejects.toBeInstanceOf(ValidationError);
  });
});
