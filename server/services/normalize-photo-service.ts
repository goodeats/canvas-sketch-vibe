import decodeHeic from 'heic-decode';
import sharp from 'sharp';
import {
  dimensionsForMaxEdge,
  isHeicLikePhoto,
  isSupportedPhotoFile,
  nextMaxEdge,
  PHOTO_FIT_MAX_ATTEMPTS,
  PHOTO_UPLOAD_MAX_BYTES,
  PHOTO_UPLOAD_MAX_MB,
  RECIPE_PNG_MAX_BYTES,
  RECIPE_PNG_MAX_EDGE,
  unreadablePhotoMessage,
  unsupportedPhotoMessage
} from '../../shared/photo/index.js';
import { ValidationError } from '../errors.js';

export interface NormalizePhotoOptions {
  maxBytes?: number;
  maxEdge?: number;
  fileName?: string;
  mimeType?: string;
}

export interface NormalizePhotoResult {
  png: Buffer;
  width: number;
  height: number;
  originalBytes: number;
}

function assertSupported(fileName: string, mimeType: string): void {
  if (!isSupportedPhotoFile({ type: mimeType, name: fileName })) {
    throw new ValidationError(unsupportedPhotoMessage());
  }
}

async function decodeToRawRgba(
  buffer: Buffer,
  fileName: string,
  mimeType: string
): Promise<{ width: number; height: number; data: Buffer }> {
  if (isHeicLikePhoto({ type: mimeType, name: fileName })) {
    try {
      const decoded = await decodeHeic({ buffer });
      return {
        width: decoded.width,
        height: decoded.height,
        data: Buffer.from(decoded.data.buffer, decoded.data.byteOffset, decoded.data.byteLength)
      };
    } catch {
      throw new ValidationError(unreadablePhotoMessage());
    }
  }

  try {
    const { data, info } = await sharp(buffer)
      .rotate()
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    return { width: info.width, height: info.height, data };
  } catch {
    throw new ValidationError(unreadablePhotoMessage());
  }
}

async function encodeFittedPng(
  raw: { width: number; height: number; data: Buffer },
  width: number,
  height: number
): Promise<Buffer> {
  let pipeline = sharp(raw.data, {
    raw: { width: raw.width, height: raw.height, channels: 4 }
  });
  if (width !== raw.width || height !== raw.height) {
    pipeline = pipeline.resize(width, height, { fit: 'fill', kernel: 'lanczos3' });
  }
  return pipeline.png({ compressionLevel: 9, adaptiveFiltering: true }).toBuffer();
}

/**
 * Decode a phone/desktop photo (HEIC/JPEG/WebP/PNG), honor EXIF orientation, and
 * return a non-interlaced PNG within the given byte and edge caps.
 */
export async function normalizePhotoToPng(
  buffer: Buffer,
  options: NormalizePhotoOptions = {}
): Promise<NormalizePhotoResult> {
  const maxBytes = options.maxBytes ?? RECIPE_PNG_MAX_BYTES;
  const maxEdge = options.maxEdge ?? RECIPE_PNG_MAX_EDGE;
  const fileName = options.fileName ?? 'photo';
  const mimeType = options.mimeType ?? '';

  if (buffer.byteLength === 0) {
    throw new ValidationError(unreadablePhotoMessage());
  }
  if (buffer.byteLength > PHOTO_UPLOAD_MAX_BYTES) {
    throw new ValidationError(`Photo must be ${PHOTO_UPLOAD_MAX_MB}MB or smaller before conversion.`);
  }

  assertSupported(fileName, mimeType);

  const raw = await decodeToRawRgba(buffer, fileName, mimeType);
  if (raw.width < 1 || raw.height < 1) {
    throw new ValidationError(unreadablePhotoMessage());
  }

  let edge = Math.min(maxEdge, Math.max(raw.width, raw.height));
  for (let attempt = 0; attempt < PHOTO_FIT_MAX_ATTEMPTS; attempt += 1) {
    const dims = dimensionsForMaxEdge(raw.width, raw.height, edge);
    const png = await encodeFittedPng(raw, dims.width, dims.height);
    if (png.byteLength <= maxBytes && dims.width <= maxEdge && dims.height <= maxEdge) {
      return {
        png,
        width: dims.width,
        height: dims.height,
        originalBytes: buffer.byteLength
      };
    }
    const next = nextMaxEdge(edge);
    if (next === null) break;
    edge = next;
  }

  throw new ValidationError(
    `Could not fit that photo within ${maxEdge}×${maxEdge} px and ${Math.round(maxBytes / 1024)} KiB.`
  );
}

export function pngBufferToDataUri(png: Buffer): string {
  return `data:image/png;base64,${png.toString('base64')}`;
}
