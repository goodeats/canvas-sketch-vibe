import { PNG } from 'pngjs';

/** v1 pixel-image limits (PAT-76). */
export const MAX_PNG_BASE64_BYTES = 512 * 1024;
export const MAX_PNG_EDGE = 1024;
export const PNG_DATA_URI_PREFIX = 'data:image/png;base64,';

export interface RgbaBuffer {
  width: number;
  height: number;
  data: Buffer;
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
    throw new Error(`PNG data URI could not be decoded: ${(error as Error).message}`);
  }
  if (bytes.length === 0) {
    throw new Error('PNG data URI could not be decoded: empty payload');
  }
  let png: PNG;
  try {
    png = PNG.sync.read(bytes);
  } catch (error) {
    throw new Error(`PNG data URI could not be decoded: ${(error as Error).message}`);
  }
  if (png.width > MAX_PNG_EDGE || png.height > MAX_PNG_EDGE) {
    throw new Error(`PNG dimensions ${png.width}×${png.height} exceed ${MAX_PNG_EDGE}×${MAX_PNG_EDGE}`);
  }
  if (png.width < 1 || png.height < 1 || png.data === null) {
    throw new Error('PNG must be at least 1×1');
  }
  return { width: png.width, height: png.height, data: png.data };
}
