import { PNG } from 'pngjs';
import { describe, expect, it } from 'vitest';
import { decodePngDataUri, MAX_PNG_DECODED_BYTES, MAX_PNG_EDGE } from '../src/image/png-data-uri.js';
import { preparePngCutout } from '../src/image/prepare-png-cutout.js';
import { imageDesign } from '../src/recipe/schema-image.js';
import { pngChunkBytes } from './png-uri.js';

function cutout(width = 3, height = 1) {
  const png = new PNG({ width, height, fill: true });
  png.data.set([255, 0, 0, 255, 0, 255, 0, 127, 0, 0, 255, 0]);
  return PNG.sync.write(png);
}

describe('preparePngCutout', () => {
  it('keeps the full non-square image and soft alpha edges in a recipe', () => {
    const image = imageDesign.parse(preparePngCutout(cutout()));
    expect(image.fit).toBe('contain');
    expect(decodePngDataUri(image.source.uri)).toEqual({
      width: 3,
      height: 1,
      data: Buffer.from([255, 0, 0, 255, 0, 255, 0, 127, 0, 0, 255, 0])
    });
  });

  it('accepts both limits exactly and rejects one additional PNG byte', () => {
    const png = cutout(MAX_PNG_EDGE);
    // Insert a valid ancillary chunk before IEND to control the exact file length.
    function padded(length: number) {
      const chunk = pngChunkBytes('paDd', Buffer.alloc(length - png.length - 12));
      return Buffer.concat([png.subarray(0, -12), chunk, png.subarray(-12)]);
    }
    const image = imageDesign.parse(preparePngCutout(padded(MAX_PNG_DECODED_BYTES)));
    expect(decodePngDataUri(image.source.uri).width).toBe(MAX_PNG_EDGE);
    expect(() => preparePngCutout(padded(MAX_PNG_DECODED_BYTES + 1))).toThrow(/bytes/);
  });

  it.each([
    [MAX_PNG_EDGE + 1, 1],
    [1, MAX_PNG_EDGE + 1]
  ])('rejects %i by %i pixels', (width, height) => {
    expect(() => preparePngCutout(cutout(width, height))).toThrow(/dimensions/);
  });

  it('rejects invalid signatures and truncated chunks', () => {
    expect(() => preparePngCutout(Buffer.from('invalid'))).toThrow(/not a PNG/);
    expect(() => preparePngCutout(cutout().subarray(0, -1))).toThrow(/truncated/);
  });

  it('rejects empty masks and opaque images', () => {
    const png = new PNG({ width: 1, height: 1, fill: true });
    expect(() => preparePngCutout(PNG.sync.write(png))).toThrow(/fully transparent/);
    png.data[3] = 255;
    expect(() => preparePngCutout(PNG.sync.write(png))).toThrow(/requires transparency/);
  });
});
