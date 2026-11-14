/**
 * Client stand-in for `packages/triangle-core/src/image/png-data-uri.ts`.
 * The real module uses `node:zlib` and `pngjs`. Lab previews non-pixel recipes,
 * which never call this. Pixel fill and stroke stay a server save (T-34).
 */
export interface RgbaBuffer {
  width: number;
  height: number;
  data: Uint8Array;
}

export function decodePngDataUri(_uri: string): RgbaBuffer {
  throw new Error('Pixel images are not previewed in the browser. Lab does not edit pixel fill or stroke.');
}
