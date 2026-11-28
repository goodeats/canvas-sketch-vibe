import { PNG } from 'pngjs';
import { describe, expect, it } from 'vitest';
import { MAX_PNG_BASE64_BYTES as LEGACY_BASE64_CAP } from '../src/engines/png-v1-4-0.js';
import {
  assertDecodedPngSize,
  decodedPngByteLength,
  decodePngDataUri,
  MAX_PNG_BASE64_CHARS,
  MAX_PNG_DECODED_BYTES,
  PNG_DATA_URI_PREFIX
} from '../src/image/png-data-uri.js';
import { ENGINE_VERSION, generate, parseRecipe, RecipeError } from '../src/index.js';
import { rgbaPngDataUri } from './png-uri.js';

/** Build a compressible PNG whose decoded file size is at least `minBytes`. */
function compressiblePngBytes(minBytes: number): Buffer {
  // A wide low-entropy RGBA strip compresses poorly enough once padded via size.
  let width = 512;
  let height = 512;
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const png = new PNG({ width, height, fill: true });
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const offset = (y * width + x) * 4;
        // Mild spatial noise keeps the stream from collapsing to nothing, but still
        // under the edge limit while we grow toward the decoded-byte target.
        png.data[offset] = (x + y) % 256;
        png.data[offset + 1] = (x * 3) % 256;
        png.data[offset + 2] = (y * 5) % 256;
        png.data[offset + 3] = 255;
      }
    }
    const bytes = PNG.sync.write(png, { deflateLevel: 1 });
    if (bytes.length >= minBytes) return bytes;
    if (width < 1024) width = Math.min(1024, width + 64);
    else height = Math.min(1024, height + 64);
  }
  throw new Error(`could not build a PNG of at least ${minBytes} bytes`);
}

function recipeWithUri(uri: string) {
  return {
    schemaVersion: 1,
    canvas: { width: 64, height: 64, background: '#000000' },
    layers: [
      {
        designs: {
          layout: { style: 'grid', rows: 2, columns: 2 },
          size: { min: 10, max: 10, format: 'percent', basis: 'canvas-width' },
          palette: ['#ffffff'],
          fill: { basis: 'pixel' },
          image: { source: { type: 'data-uri', uri }, fit: 'fill' }
        }
      }
    ]
  };
}

describe('decoded PNG limit (PAT-118 / engine 2.3.0)', () => {
  it('computes decoded length without allocating and rejects 512 KiB + 1', () => {
    expect(decodedPngByteLength('AAAA')).toBe(3);
    expect(decodedPngByteLength('AA==')).toBe(1);
    expect(decodedPngByteLength('AAA=')).toBe(2);

    const over = 'A'.repeat(Math.ceil(((MAX_PNG_DECODED_BYTES + 1) * 4) / 3));
    expect(decodedPngByteLength(over)).toBeGreaterThan(MAX_PNG_DECODED_BYTES);
    expect(() => assertDecodedPngSize(over)).toThrow(
      new RegExp(
        `PNG must be at most ${MAX_PNG_DECODED_BYTES} bytes \\(512 KiB\\) decoded; got ${decodedPngByteLength(over)}`
      )
    );

    const huge = 'A'.repeat(MAX_PNG_BASE64_CHARS + 1);
    expect(() => assertDecodedPngSize(huge)).toThrow(/512 KiB\) decoded; got/);
  });

  it('accepts a ~425 KiB PNG on the current engine and rejects it on 1.4.0 with an upgrade hint', () => {
    const target = Math.floor(425 * 1024);
    const bytes = compressiblePngBytes(target);
    expect(bytes.length).toBeGreaterThan(400 * 1024);
    expect(bytes.length).toBeLessThanOrEqual(MAX_PNG_DECODED_BYTES);
    const base64 = bytes.toString('base64');
    expect(base64.length).toBeGreaterThan(LEGACY_BASE64_CAP);

    const uri = `${PNG_DATA_URI_PREFIX}${base64}`;
    expect(() => decodePngDataUri(uri)).not.toThrow();
    const recipe = parseRecipe(recipeWithUri(uri));
    expect(generate(recipe, 'png-limit').engineVersion).toBe(ENGINE_VERSION);

    expect(() => generate(recipe, 'png-limit', '1.4.0')).toThrow(/engine 1\.4\.0 caps PNG data URIs/);
    expect(() => generate(recipe, 'png-limit', '1.4.0')).toThrow(/upgrade explicitly/);
    expect(() => generate(recipe, 'png-limit', '2.2.0')).toThrow(/engine 2\.2\.0 caps PNG data URIs/);
  });

  it('reports the precise path when schema rejects a decoded payload over 512 KiB', () => {
    const overChars = Math.ceil(((MAX_PNG_DECODED_BYTES + 1) * 4) / 3);
    // Pad to a multiple of 4 for the base64 alphabet check.
    const padded = overChars + ((4 - (overChars % 4)) % 4);
    const uri = `${PNG_DATA_URI_PREFIX}${'A'.repeat(padded)}`;
    try {
      parseRecipe(recipeWithUri(uri));
      expect.unreachable('expected RecipeError');
    } catch (error) {
      expect(error).toBeInstanceOf(RecipeError);
      const issues = (error as RecipeError).issues;
      expect(issues.some((issue) => issue.path.join('.') === 'layers.0.designs.image.source.uri')).toBe(true);
      expect((error as Error).message).toMatch(
        new RegExp(`PNG must be at most ${MAX_PNG_DECODED_BYTES} bytes \\(512 KiB\\) decoded; got`)
      );
    }
  });

  it('still accepts small PNGs under the legacy base64 cap on older pins', () => {
    const uri = rgbaPngDataUri(2, 2, [
      [255, 0, 0, 255],
      [0, 255, 0, 255],
      [0, 0, 255, 255],
      [255, 255, 255, 255]
    ]);
    const recipe = parseRecipe(recipeWithUri(uri));
    expect(generate(recipe, 'tiny', '1.4.0').items.length).toBe(4);
  });
});
