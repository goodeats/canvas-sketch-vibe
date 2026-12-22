import sharp from 'sharp';

export const RASTER_QUALITY_DEFAULT = 90;

/**
 * Convert a PNG buffer to JPG, flattening alpha onto the given background (recipe canvas).
 * Post-resvg only — never touches frozen engines.
 */
export async function pngToJpg(
  png: Uint8Array,
  options: { quality?: number; background?: string } = {}
): Promise<Uint8Array> {
  const quality = options.quality ?? RASTER_QUALITY_DEFAULT;
  const background = options.background ?? '#ffffff';
  const body = await sharp(Buffer.from(png))
    .flatten({ background })
    .jpeg({ quality, mozjpeg: true })
    .toBuffer();
  return new Uint8Array(body);
}

/** Convert a PNG buffer to WebP. Alpha is preserved. */
export async function pngToWebp(
  png: Uint8Array,
  options: { quality?: number; width?: number } = {}
): Promise<Uint8Array> {
  const quality = options.quality ?? RASTER_QUALITY_DEFAULT;
  const image = sharp(png);
  if (options.width) image.resize({ width: options.width, withoutEnlargement: true });
  const body = await image.webp({ quality }).toBuffer();
  return new Uint8Array(body);
}
