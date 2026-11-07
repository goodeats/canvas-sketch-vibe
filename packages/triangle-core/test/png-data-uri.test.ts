import { describe, expect, it } from 'vitest';
import { decodePngDataUri } from '../src/image/png-data-uri.js';
import { parseRecipe, RecipeError } from '../src/index.js';
import { pngBytes, pngDataUriFromBytes, quadrant2x2Uri, zerosIdat } from './png-uri.js';

function recipeWithImage(uri: string) {
  return {
    schemaVersion: 1 as const,
    canvas: { width: 20, height: 20, background: '#000000' },
    layers: [
      {
        designs: {
          layout: { style: 'grid' as const, rows: 2, columns: 2 },
          size: { min: 4, max: 4, format: 'pixel' as const },
          palette: ['#ffffff'],
          fill: { basis: 'pixel' as const },
          image: { source: { type: 'data-uri' as const, uri } }
        }
      }
    ]
  };
}

describe('PNG decode resource bounds', () => {
  it('still decodes a valid 2×2 PNG', () => {
    const buffer = decodePngDataUri(quadrant2x2Uri);
    expect(buffer.width).toBe(2);
    expect(buffer.height).toBe(2);
    expect(buffer.data.length).toBe(16);
  });

  it('rejects a decompression-bomb IHDR before inflate (parseRecipe / validate path)', () => {
    const uri = pngDataUriFromBytes(pngBytes({ width: 65535, height: 65535, idat: zerosIdat(64) }));
    const started = Date.now();
    expect(() => parseRecipe(recipeWithImage(uri))).toThrow(RecipeError);
    expect(() => parseRecipe(recipeWithImage(uri))).toThrow(/65535.+1024/);
    expect(Date.now() - started).toBeLessThan(1000);
  });

  it('rejects interlaced PNGs before decode', () => {
    const uri = pngDataUriFromBytes(pngBytes({ width: 2, height: 2, interlace: 1, idat: zerosIdat(32) }));
    expect(() => parseRecipe(recipeWithImage(uri))).toThrow(RecipeError);
    expect(() => parseRecipe(recipeWithImage(uri))).toThrow(/interlaced PNG is not supported/);
  });

  it('rejects IDAT that inflates past the IHDR bound', () => {
    const uri = pngDataUriFromBytes(
      pngBytes({ width: 2, height: 2, colorType: 6, bitDepth: 8, idat: zerosIdat(1_000_000) })
    );
    expect(() => parseRecipe(recipeWithImage(uri))).toThrow(RecipeError);
    expect(() => parseRecipe(recipeWithImage(uri))).toThrow(/inflate output exceeds bound/);
  });

  it('rejects truncated, non-PNG, and missing-IHDR payloads', () => {
    const truncated = pngDataUriFromBytes(
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0])
    );
    expect(() => parseRecipe(recipeWithImage(truncated))).toThrow(RecipeError);
    expect(() => parseRecipe(recipeWithImage(truncated))).toThrow(/could not be decoded/);

    const notPng = pngDataUriFromBytes(Buffer.from('not-a-png-file'));
    expect(() => parseRecipe(recipeWithImage(notPng))).toThrow(/not a PNG|could not be decoded/);

    const noIhdr = pngDataUriFromBytes(
      Buffer.concat([
        Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
        Buffer.from([0, 0, 0, 0, 0x49, 0x44, 0x41, 0x54, 0, 0, 0, 0])
      ])
    );
    expect(() => parseRecipe(recipeWithImage(noIhdr))).toThrow(/missing IHDR|could not be decoded/);
  });
});
