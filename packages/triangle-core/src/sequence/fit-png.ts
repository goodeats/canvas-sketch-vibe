import { PNG } from 'pngjs';
import { MAX_PNG_BASE64_BYTES, MAX_PNG_EDGE, PNG_DATA_URI_PREFIX } from '../image/png-data-uri.js';

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/**
 * Fit a source frame to the embedded-image limits (≤1024 px per edge and ≤512 KiB of base64).
 * PAT-118 measures the base64 string, so the PNG file itself must stay under about 384 KiB.
 * A frame that already fits is returned unchanged. Anything else is area-averaged from the
 * original pixels and re-encoded until it fits.
 */
export function fitPngBytes(bytes: Buffer, label = 'frame'): Buffer {
  const header = readPngHeader(bytes);
  if (header && header.interlace === 0 && withinLimits(bytes, header.width, header.height)) {
    return bytes;
  }

  let decoded: PNG;
  try {
    decoded = PNG.sync.read(bytes);
  } catch (error) {
    throw new Error(`triangle sequence: ${label} is not a readable PNG (${(error as Error).message})`);
  }
  if (decoded.width < 1 || decoded.height < 1) {
    throw new Error(`triangle sequence: ${label} must be at least 1×1`);
  }

  let maxEdge = Math.min(MAX_PNG_EDGE, Math.max(decoded.width, decoded.height));
  for (let attempt = 0; attempt < 32; attempt += 1) {
    const dims = dimensionsForMaxEdge(decoded.width, decoded.height, maxEdge);
    const png = encodeFitted(decoded, dims.width, dims.height);
    if (withinLimits(png, dims.width, dims.height)) return png;
    const next = Math.floor(maxEdge * 0.85);
    if (next < 1 || next >= maxEdge) break;
    maxEdge = next;
  }

  throw new Error(
    `triangle sequence: ${label} could not be fitted within ${MAX_PNG_EDGE}px per edge and ${MAX_PNG_BASE64_BYTES} bytes of base64`
  );
}

export function pngBytesToDataUri(bytes: Buffer): string {
  return `${PNG_DATA_URI_PREFIX}${bytes.toString('base64')}`;
}

function withinLimits(bytes: Buffer, width: number, height: number): boolean {
  return (
    width >= 1 &&
    height >= 1 &&
    width <= MAX_PNG_EDGE &&
    height <= MAX_PNG_EDGE &&
    bytes.toString('base64').length <= MAX_PNG_BASE64_BYTES
  );
}

function readPngHeader(bytes: Buffer): { width: number; height: number; interlace: number } | undefined {
  if (bytes.length < 29 || !bytes.subarray(0, 8).equals(PNG_SIGNATURE)) return undefined;
  if (bytes.readUInt32BE(8) < 13) return undefined;
  if (bytes.subarray(12, 16).toString('ascii') !== 'IHDR') return undefined;
  return {
    width: bytes.readUInt32BE(16),
    height: bytes.readUInt32BE(20),
    interlace: bytes[28] ?? 1
  };
}

function dimensionsForMaxEdge(
  width: number,
  height: number,
  maxEdge: number
): { width: number; height: number } {
  const edge = Math.max(width, height);
  if (edge <= maxEdge) return { width, height };
  const scale = maxEdge / edge;
  return {
    width: Math.max(1, Math.floor(width * scale)),
    height: Math.max(1, Math.floor(height * scale))
  };
}

function encodeFitted(src: PNG, width: number, height: number): Buffer {
  const image = width === src.width && height === src.height ? src : resample(src, width, height);
  return PNG.sync.write(image, { deflateLevel: 9 });
}

function resample(src: PNG, width: number, height: number): PNG {
  const dst = new PNG({ width, height });
  const srcData = src.data;
  const dstData = dst.data;
  for (let y = 0; y < height; y += 1) {
    const y0 = (y * src.height) / height;
    const y1 = ((y + 1) * src.height) / height;
    const yStart = Math.floor(y0);
    const yEnd = Math.min(src.height, Math.max(yStart + 1, Math.ceil(y1 - 1e-9)));
    for (let x = 0; x < width; x += 1) {
      const x0 = (x * src.width) / width;
      const x1 = ((x + 1) * src.width) / width;
      const xStart = Math.floor(x0);
      const xEnd = Math.min(src.width, Math.max(xStart + 1, Math.ceil(x1 - 1e-9)));
      let red = 0;
      let green = 0;
      let blue = 0;
      let alpha = 0;
      let weightSum = 0;
      for (let sy = yStart; sy < yEnd; sy += 1) {
        const yWeight = Math.min(sy + 1, y1) - Math.max(sy, y0);
        if (yWeight <= 0) continue;
        for (let sx = xStart; sx < xEnd; sx += 1) {
          const xWeight = Math.min(sx + 1, x1) - Math.max(sx, x0);
          if (xWeight <= 0) continue;
          const weight = xWeight * yWeight;
          const offset = (sy * src.width + sx) * 4;
          red += (srcData[offset] ?? 0) * weight;
          green += (srcData[offset + 1] ?? 0) * weight;
          blue += (srcData[offset + 2] ?? 0) * weight;
          alpha += (srcData[offset + 3] ?? 0) * weight;
          weightSum += weight;
        }
      }
      const offset = (y * width + x) * 4;
      if (weightSum <= 0) continue;
      dstData[offset] = Math.round(red / weightSum);
      dstData[offset + 1] = Math.round(green / weightSum);
      dstData[offset + 2] = Math.round(blue / weightSum);
      dstData[offset + 3] = Math.round(alpha / weightSum);
    }
  }
  return dst;
}
