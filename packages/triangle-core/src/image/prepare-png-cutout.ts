import { decodePngDataUri, MAX_PNG_DECODED_BYTES, PNG_DATA_URI_PREFIX } from './png-data-uri.js';

/** Prepare an already segmented PNG as a recipe image without resampling its alpha edges. */
export function preparePngCutout(bytes: Buffer) {
  if (bytes.length > MAX_PNG_DECODED_BYTES) {
    throw new Error(`Cutout PNG must be at most ${MAX_PNG_DECODED_BYTES} bytes`);
  }

  const uri = PNG_DATA_URI_PREFIX + bytes.toString('base64');
  const { data } = decodePngDataUri(uri);
  let visible = false;
  let transparent = false;
  for (let i = 3; i < data.length; i += 4) {
    const alpha = data.readUInt8(i);
    if (alpha > 0) visible = true;
    if (alpha < 255) transparent = true;
    if (visible && transparent) {
      return { source: { type: 'data-uri', uri }, fit: 'contain' } as const;
    }
  }
  throw new Error(visible ? 'Cutout PNG requires transparency' : 'Cutout PNG is fully transparent');
}
