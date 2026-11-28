import { inflateSync } from 'node:zlib';
import { PNG } from 'pngjs';

/**
 * Live PNG decoder (engine 2.3.0+ / parse-time validation). Decoded payload ≤ 512 KiB
 * (PAT-118). Historical engines 1.4.0–2.2.0 keep the base64-length check in
 * `engines/png-v1-4-0.ts`.
 */
export const MAX_PNG_DECODED_BYTES = 512 * 1024;
/** `ceil(MAX_PNG_DECODED_BYTES / 3) * 4` — reject huge strings before decode. */
export const MAX_PNG_BASE64_CHARS = 699_052;
/** @deprecated Alias kept for sequence fit callers; equals {@link MAX_PNG_DECODED_BYTES}. */
export const MAX_PNG_BASE64_BYTES = MAX_PNG_DECODED_BYTES;
export const MAX_PNG_EDGE = 1024;
export const PNG_DATA_URI_PREFIX = 'data:image/png;base64,';

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/** PNG spec allowed bit depths per colour type. */
const PNG_DEPTHS: Record<number, ReadonlySet<number>> = {
  0: new Set([1, 2, 4, 8, 16]),
  2: new Set([8, 16]),
  3: new Set([1, 2, 4, 8]),
  4: new Set([8, 16]),
  6: new Set([8, 16])
};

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
  const rowBytes = ((width * channels * bitDepth + 7) >> 3) + 1;
  return rowBytes * height;
}

/**
 * Decoded byte length of a standard base64 payload without allocating.
 * `floor(len · 3 / 4) − padding`, where padding is the number of trailing `=` (0–2).
 */
export function decodedPngByteLength(base64: string): number {
  const len = base64.length;
  let padding = 0;
  if (len >= 1 && base64.charAt(len - 1) === '=') padding += 1;
  if (len >= 2 && base64.charAt(len - 2) === '=') padding += 1;
  return Math.floor((len * 3) / 4) - padding;
}

export function assertDecodedPngSize(base64: string): void {
  if (base64.length > MAX_PNG_BASE64_CHARS) {
    const got = decodedPngByteLength(base64);
    throw new Error(`PNG must be at most ${MAX_PNG_DECODED_BYTES} bytes (512 KiB) decoded; got ${got}`);
  }
  const decoded = decodedPngByteLength(base64);
  if (decoded > MAX_PNG_DECODED_BYTES) {
    throw new Error(`PNG must be at most ${MAX_PNG_DECODED_BYTES} bytes (512 KiB) decoded; got ${decoded}`);
  }
}

function parseIhdr(data: Buffer): Omit<PngHeader, 'idat'> {
  const width = data.readUInt32BE(0);
  const height = data.readUInt32BE(4);
  const bitDepth = data.readUInt8(8);
  const colorType = data.readUInt8(9);
  const compression = data.readUInt8(10);
  const filter = data.readUInt8(11);
  const interlace = data.readUInt8(12);
  const depths = PNG_DEPTHS[colorType];
  if (depths === undefined) throw decodeError('unsupported color type');
  if (!depths.has(bitDepth)) throw decodeError('unsupported bit depth');
  if (compression !== 0) throw decodeError('unsupported compression method');
  if (filter !== 0) throw decodeError('unsupported filter method');
  return { width, height, bitDepth, colorType, interlace };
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

    if (type === 'IHDR') {
      if (header !== undefined) throw decodeError('duplicate IHDR');
      if (offset !== PNG_SIGNATURE.length) throw decodeError('misplaced IHDR');
      if (length !== 13) throw decodeError('invalid IHDR');
      header = parseIhdr(data);
    } else if (header === undefined) {
      throw decodeError('IHDR must be the first chunk');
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
  assertDecodedPngSize(payload);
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
  if (png.width !== header.width || png.height !== header.height) {
    throw decodeError('decoded dimensions do not match IHDR');
  }
  if (png.data === null || png.data.length !== header.width * header.height * 4) {
    throw decodeError('decoded bitmap size mismatch');
  }
  return { width: png.width, height: png.height, data: png.data };
}
