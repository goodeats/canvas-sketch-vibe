import { crc32, deflateSync } from 'node:zlib';
import { PNG } from 'pngjs';

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

export function pngChunkBytes(type: string, data: Buffer): Buffer {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const typeBytes = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBytes, data])));
  return Buffer.concat([length, typeBytes, data, crc]);
}

export function pngIhdrFields(input: {
  width: number;
  height: number;
  bitDepth?: number;
  colorType?: number;
  compression?: number;
  filter?: number;
  interlace?: number;
}): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(input.width, 0);
  ihdr.writeUInt32BE(input.height, 4);
  ihdr[8] = input.bitDepth ?? 8;
  ihdr[9] = input.colorType ?? 6;
  ihdr[10] = input.compression ?? 0;
  ihdr[11] = input.filter ?? 0;
  ihdr[12] = input.interlace ?? 0;
  return ihdr;
}

/** Craft a PNG byte stream (tests only). IHDR fields are written as given; IDAT may be omitted. */
export function pngBytes(input: {
  width: number;
  height: number;
  bitDepth?: number;
  colorType?: number;
  compression?: number;
  filter?: number;
  interlace?: number;
  extraChunks?: Buffer[];
  idat?: Buffer;
  iend?: boolean;
}): Buffer {
  const parts = [PNG_SIGNATURE, pngChunkBytes('IHDR', pngIhdrFields(input))];
  if (input.extraChunks !== undefined) parts.push(...input.extraChunks);
  if (input.idat !== undefined) parts.push(pngChunkBytes('IDAT', input.idat));
  if (input.iend !== false) parts.push(pngChunkBytes('IEND', Buffer.alloc(0)));
  return Buffer.concat(parts);
}

export function pngDataUriFromBytes(bytes: Buffer): string {
  return `data:image/png;base64,${bytes.toString('base64')}`;
}

/** Highly compressible IDAT used to prove inflate is bounded. */
export function zerosIdat(byteLength: number): Buffer {
  return deflateSync(Buffer.alloc(byteLength));
}

/** Encode a row-major RGBA pixel list as a PNG data URI (test/fixture helper). */
export function rgbaPngDataUri(
  width: number,
  height: number,
  pixels: readonly (readonly [number, number, number, number])[]
): string {
  const png = new PNG({ width, height, fill: true });
  for (let index = 0; index < pixels.length; index += 1) {
    const pixel = pixels[index];
    if (!pixel) continue;
    const offset = index * 4;
    png.data[offset] = pixel[0];
    png.data[offset + 1] = pixel[1];
    png.data[offset + 2] = pixel[2];
    png.data[offset + 3] = pixel[3];
  }
  return `data:image/png;base64,${PNG.sync.write(png).toString('base64')}`;
}

export const quadrant2x2Uri = rgbaPngDataUri(2, 2, [
  [255, 0, 0, 255],
  [0, 255, 0, 255],
  [0, 0, 255, 255],
  [255, 255, 255, 255]
]);
