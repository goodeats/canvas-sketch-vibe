import { PNG } from 'pngjs';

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
