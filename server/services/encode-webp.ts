import sharp from 'sharp';

function chunk(tag: string, bytes: Buffer): Buffer {
  const out = Buffer.alloc(8 + bytes.length + (bytes.length % 2));
  out.write(tag);
  out.writeUInt32LE(bytes.length, 4);
  bytes.copy(out, 8);
  return out;
}

// Sharp's animated writer coalesces identical frames. Wrap independent lossless
// VP8L images so every source delay survives, including fully transparent frames.
export async function encodeAnimatedWebp(
  frames: Buffer[],
  delaysMs: number[],
  loop: number,
  checkSize: (bytes: number) => void,
  signal?: AbortSignal,
  cutout?: (index: number) => Buffer
): Promise<Buffer> {
  const canvas = Buffer.alloc(10);
  canvas[0] = 0x12; // alpha + animation
  const animation = Buffer.alloc(6);
  animation.writeUInt16LE(loop, 4);
  const extendedHeader = chunk('VP8X', canvas);
  const parts = [Buffer.from('WEBP'), extendedHeader, chunk('ANIM', animation)];
  let size = 8 + parts.reduce((sum, part) => sum + part.length, 0);
  for (const [index, png] of frames.entries()) {
    signal?.throwIfAborted();
    const { data, info } = await sharp(cutout?.(index) ?? png)
      .webp({ lossless: true })
      .toBuffer({ resolveWithObject: true });
    if (data.toString('ascii', 12, 16) !== 'VP8L') throw new Error('Expected lossless WebP frame');
    const header = Buffer.alloc(16);
    header.writeUIntLE(info.width - 1, 6, 3);
    header.writeUIntLE(info.height - 1, 9, 3);
    const delay = delaysMs[index];
    if (delay === undefined) throw new Error('Missing WebP frame delay');
    header.writeUIntLE(delay, 12, 3);
    header[15] = 2; // replace the whole canvas without blending over the previous frame
    if (index === 0) header.copy(extendedHeader, 12, 6, 12);
    size += 8 + header.length + data.length - 12;
    checkSize(size);
    parts.push(chunk('ANMF', Buffer.concat([header, data.subarray(12)])));
  }
  return chunk('RIFF', Buffer.concat(parts));
}
