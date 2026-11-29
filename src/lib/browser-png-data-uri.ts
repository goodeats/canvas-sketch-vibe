/**
 * Client stand-in for `packages/triangle-core/src/image/png-data-uri.ts` and
 * the frozen `engines/png-v1-4-0.ts` (used by engines 1.4.0–2.2.0). The real
 * modules use `node:zlib` and `pngjs`. Lab previews non-pixel recipes, which
 * never call this. Pixel fill and stroke stay a server save (T-34).
 */
export const MAX_PNG_DECODED_BYTES = 512 * 1024;
export const MAX_PNG_BASE64_CHARS = 699_052;
export const MAX_PNG_BASE64_BYTES = MAX_PNG_DECODED_BYTES;
export const MAX_PNG_EDGE = 1024;
export const PNG_DATA_URI_PREFIX = 'data:image/png;base64,';

export interface RgbaBuffer {
  width: number;
  height: number;
  data: Uint8Array;
}

export function decodedPngByteLength(base64: string): number {
  const len = base64.length;
  let padding = 0;
  if (len >= 1 && base64.charAt(len - 1) === '=') padding += 1;
  if (len >= 2 && base64.charAt(len - 2) === '=') padding += 1;
  return Math.floor((len * 3) / 4) - padding;
}

export function assertDecodedPngSize(_base64: string): void {
  throw new Error('Pixel images are not previewed in the browser. Lab does not edit pixel fill or stroke.');
}

export function decodePngDataUri(_uri: string): RgbaBuffer {
  throw new Error('Pixel images are not previewed in the browser. Lab does not edit pixel fill or stroke.');
}
