import { inflateSync } from 'node:zlib';
import { PNG } from 'pngjs';

/** v1 pixel-image limits (PAT-76). */
export const MAX_PNG_BASE64_BYTES = 512 * 1024;
export const MAX_PNG_EDGE = 1024;
export const PNG_DATA_URI_PREFIX = 'data:image/png;base64,';

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const PNG_CHANNELS: Record<number, number> = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };

export interface RgbaBuffer {
  width: number;
  height: number;
  data: Buffer;
}

interface PngHeader {
  width: number;
  height: number;
  bitDepth: number;
  colorType: number;
  interlace: number;
  idat: Buffer;
}

function decodeError(detail: string): Error {
  return new Error(`PNG data URI could not be decoded: ${detail}`);
}

function pngInflateBound(width: number, height: number, bitDepth: number, colorType: number): number {
  const channels = PNG_CHANNELS[colorType];
  if (channels === undefined) throw decodeError('unsupported color type');
  // Uncompressed IDAT is filter byte + packed samples per row. Matches w*h*bpp+h at 8-bit.
  const rowBytes = ((width * channels * bitDepth + 7) >> 3) + 1;
  return rowBytes * height;
}

function inspectPng(bytes: Buffer): PngHeader {
  if (bytes.length < PNG_SIGNATURE.length || !bytes.subarray(0, PNG_SIGNATURE.length).equals(PNG_SIGNATURE)) {
    throw decodeError('not a PNG');
  }

  let offset = PNG_SIGNATURE.length;
  let header: Omit<PngHeader, 'idat'> | undefined;
  const idat: Buffer[] = [];

  while (offset + 8 <= bytes.length) {
    const length = bytes.readUInt32BE(offset);
    if (length > bytes.length - offset - 12) throw decodeError('truncated chunk');
    const type = bytes.subarray(offset + 4, offset + 8).toString('latin1');
    const data = bytes.subarray(offset + 8, offset + 8 + length);
    if (header === undefined) {
      if (type !== 'IHDR' || length !== 13) throw decodeError('missing IHDR');
      header = {
        width: data.readUInt32BE(0),
        height: data.readUInt32BE(4),
        bitDepth: data.readUInt8(8),
        colorType: data.readUInt8(9),
        interlace: data.readUInt8(12)
      };
    } else if (type === 'IDAT') {
      idat.push(data);
    } else if (type === 'IEND') {
      break;
    }
    offset += 12 + length;
  }

  if (header === undefined) throw decodeError('missing IHDR');
  return { ...header, idat: Buffer.concat(idat) };
}

/** Decode a PNG data URI into RGBA. Callers wrap the thrown Error as RecipeError. */
export function decodePngDataUri(uri: string): RgbaBuffer {
  if (!uri.startsWith(PNG_DATA_URI_PREFIX)) {
    throw new Error('PNG data URI must start with data:image/png;base64,');
  }
  const payload = uri.slice(PNG_DATA_URI_PREFIX.length);
  if (payload.length > MAX_PNG_BASE64_BYTES) {
    throw new Error(`PNG data URI base64 exceeds ${MAX_PNG_BASE64_BYTES} bytes`);
  }
  let bytes: Buffer;
  try {
    bytes = Buffer.from(payload, 'base64');
  } catch (error) {
    throw decodeError((error as Error).message);
  }
  if (bytes.length === 0) throw decodeError('empty payload');

  const header = inspectPng(bytes);
  if (header.width < 1 || header.height < 1) throw new Error('PNG must be at least 1×1');
  if (header.width > MAX_PNG_EDGE || header.height > MAX_PNG_EDGE) {
    throw new Error(`PNG dimensions ${header.width}×${header.height} exceed ${MAX_PNG_EDGE}×${MAX_PNG_EDGE}`);
  }
  if (header.interlace !== 0) {
    throw new Error('interlaced PNG is not supported');
  }

  const maxOutputLength = pngInflateBound(header.width, header.height, header.bitDepth, header.colorType);
  if (header.idat.length === 0) throw decodeError('missing IDAT');
  try {
    inflateSync(header.idat, { maxOutputLength });
  } catch (error) {
    const message = (error as Error).message;
    if (error instanceof RangeError) {
      throw decodeError(`inflate output exceeds bound (${message})`);
    }
    throw decodeError(message);
  }

  let png: PNG;
  try {
    png = PNG.sync.read(bytes);
  } catch (error) {
    throw decodeError((error as Error).message);
  }
  if (png.width > MAX_PNG_EDGE || png.height > MAX_PNG_EDGE) {
    throw new Error(`PNG dimensions ${png.width}×${png.height} exceed ${MAX_PNG_EDGE}×${MAX_PNG_EDGE}`);
  }
  if (png.width < 1 || png.height < 1 || png.data === null) {
    throw new Error('PNG must be at least 1×1');
  }
  return { width: png.width, height: png.height, data: png.data };
}
