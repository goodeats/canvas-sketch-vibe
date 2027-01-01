import { PNG } from 'pngjs';
import { describe, expect, it } from 'vitest';
import { encodeGifBytes } from '../src/sequence/encode.js';
import {
  clampGifDelayCs,
  clampGifDelayMs,
  delayCsToMs,
  delayMsToCs,
  MIN_GIF_DELAY_CS,
  resolveGifEncodeDelaysMs
} from '../src/sequence/gif-timing.js';

function solidPng(r: number, g: number, b: number): Buffer {
  const png = new PNG({ width: 2, height: 2 });
  for (let i = 0; i < png.data.length; i += 4) {
    png.data[i] = r;
    png.data[i + 1] = g;
    png.data[i + 2] = b;
    png.data[i + 3] = 255;
  }
  return PNG.sync.write(png, { deflateLevel: 9 });
}

function firstDelayCs(bytes: Buffer): number {
  expect(bytes.subarray(0, 6).toString('ascii')).toBe('GIF89a');
  let offset = 13;
  const packed = bytes[10]!;
  if (packed & 0x80) offset += 3 * 2 ** ((packed & 0x07) + 1);
  while (offset < bytes.length) {
    const marker = bytes[offset]!;
    if (marker === 0x3b) break;
    if (marker === 0x21 && bytes[offset + 1] === 0xf9) {
      return bytes[offset + 4]! | (bytes[offset + 5]! << 8);
    }
    if (marker === 0x21) {
      offset += 2;
      while (offset < bytes.length) {
        const size = bytes[offset]!;
        offset += 1;
        if (size === 0) break;
        offset += size;
      }
      continue;
    }
    if (marker === 0x2c) {
      offset += 10;
      const local = bytes[offset - 1]!;
      if (local & 0x80) offset += 3 * 2 ** ((local & 0x07) + 1);
      offset += 1;
      while (offset < bytes.length) {
        const size = bytes[offset]!;
        offset += 1;
        if (size === 0) break;
        offset += size;
      }
      continue;
    }
    break;
  }
  throw new Error('missing graphic control');
}

describe('gif timing helpers', () => {
  it('clamps sub-2cs delays up to the browser minimum', () => {
    expect(clampGifDelayCs(0)).toBe(MIN_GIF_DELAY_CS);
    expect(clampGifDelayCs(1)).toBe(MIN_GIF_DELAY_CS);
    expect(clampGifDelayCs(2)).toBe(2);
    expect(clampGifDelayMs(5)).toBe(20);
    expect(delayMsToCs(125)).toBe(13);
    expect(delayCsToMs(13)).toBe(130);
  });

  it('preserves source delays unless fps resampling is requested', () => {
    expect(
      resolveGifEncodeDelaysMs({
        frameCount: 3,
        sourceDelaysMs: [10, 50, 200]
      })
    ).toEqual([20, 50, 200]);

    expect(
      resolveGifEncodeDelaysMs({
        frameCount: 2,
        fps: 10,
        sourceDelaysMs: [10, 10]
      })
    ).toEqual([100, 100]);
  });

  it('encodes distinct per-frame delays into the GIF graphic-control block', () => {
    const gif = encodeGifBytes({
      frames: [solidPng(255, 0, 0), solidPng(0, 255, 0)],
      delaysMs: [20, 200]
    });
    expect(firstDelayCs(gif)).toBe(2);
  });

  it('rejects mismatched delaysMs length', () => {
    expect(() =>
      encodeGifBytes({
        frames: [solidPng(1, 2, 3)],
        delaysMs: [20, 20]
      })
    ).toThrow(/delaysMs length/);
  });
});
