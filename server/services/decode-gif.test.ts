import { encodeGifBytes } from '@canvas-sketch-vibe/triangle-core/sequence';
import { PNG } from 'pngjs';
import { describe, expect, it } from 'vitest';
import { assertGifMagic, decodeGifFrames, GifDecodeError } from './decode-gif.js';

function solidPng(rgba: [number, number, number, number], size = 4): Buffer {
  const png = new PNG({ width: size, height: size });
  for (let i = 0; i < png.data.length; i += 4) {
    png.data[i] = rgba[0];
    png.data[i + 1] = rgba[1];
    png.data[i + 2] = rgba[2];
    png.data[i + 3] = rgba[3];
  }
  return PNG.sync.write(png, { deflateLevel: 9 });
}

function encodeTestGif(
  frames: Array<{ rgba: [number, number, number, number]; delayMs: number }>,
  size = 4
): Buffer {
  return encodeGifBytes({
    frames: frames.map((frame) => solidPng(frame.rgba, size)),
    delaysMs: frames.map((frame) => frame.delayMs),
    loop: 0
  });
}

describe('decodeGifFrames', () => {
  it('decodes frames with delays and can truncate via maxFrames', async () => {
    const bytes = encodeTestGif([
      { rgba: [255, 0, 0, 255], delayMs: 40 },
      { rgba: [0, 255, 0, 255], delayMs: 120 },
      { rgba: [0, 0, 255, 255], delayMs: 80 }
    ]);
    assertGifMagic(bytes);

    const all = await decodeGifFrames(bytes);
    expect(all.sourceFrameCount).toBe(3);
    expect(all.truncated).toBe(false);
    expect(all.frames).toHaveLength(3);
    expect(all.frames.map((frame) => frame.delayMs)).toEqual([40, 120, 80]);
    for (const frame of all.frames) {
      expect(PNG.sync.read(frame.png).width).toBe(4);
    }

    const truncated = await decodeGifFrames(bytes, { maxFrames: 2 });
    expect(truncated.sourceFrameCount).toBe(3);
    expect(truncated.truncated).toBe(true);
    expect(truncated.frames).toHaveLength(2);
  });

  it('rejects non-GIF payloads with a clear error', async () => {
    expect(() => assertGifMagic(Buffer.from('not-a-gif'))).toThrow(GifDecodeError);
    await expect(decodeGifFrames(Buffer.from([0x89, 0x50, 0x4e, 0x47]))).rejects.toBeInstanceOf(
      GifDecodeError
    );
  });
});
