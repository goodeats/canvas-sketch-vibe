import { PNG } from 'pngjs';
import sharp from 'sharp';

const GIF87A = Buffer.from('GIF87a');
const GIF89A = Buffer.from('GIF89a');

export class GifDecodeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'GifDecodeError';
  }
}

export interface DecodedGifFrame {
  /** PNG bytes for one fully composed frame. */
  png: Buffer;
  /** Frame delay in milliseconds (sharp / gifenc units). */
  delayMs: number;
  width: number;
  height: number;
}

export interface DecodedGif {
  frames: DecodedGifFrame[];
  /** Total pages in the source GIF before maxFrames truncation. */
  sourceFrameCount: number;
  truncated: boolean;
  loop: number;
  width: number;
  height: number;
}

export function assertGifMagic(bytes: Buffer, label = 'GIF'): void {
  if (bytes.byteLength < 6) {
    throw new GifDecodeError(`triangle retile_gif: ${label} is empty or truncated`);
  }
  const header = bytes.subarray(0, 6);
  if (!header.equals(GIF87A) && !header.equals(GIF89A)) {
    throw new GifDecodeError(`triangle retile_gif: ${label} is not a GIF (expected GIF87a/GIF89a)`);
  }
}

/**
 * Decode an animated (or still) GIF into PNG frames + millisecond delays using sharp.
 * Delays come from the container; missing delays default to 100ms (10cs).
 */
export async function decodeGifFrames(
  bytes: Buffer,
  options: { maxFrames?: number; label?: string } = {}
): Promise<DecodedGif> {
  const label = options.label ?? 'GIF';
  assertGifMagic(bytes, label);

  let metadata: Awaited<ReturnType<ReturnType<typeof sharp>['metadata']>>;
  try {
    metadata = await sharp(bytes, { animated: true, failOn: 'error' }).metadata();
  } catch (error) {
    throw new GifDecodeError(
      `triangle retile_gif: ${label} could not be decoded (${(error as Error).message})`
    );
  }
  if (metadata.format !== 'gif') {
    throw new GifDecodeError(`triangle retile_gif: ${label} is not a GIF`);
  }

  const pageCount = metadata.pages ?? 1;
  if (pageCount < 1) {
    throw new GifDecodeError(`triangle retile_gif: ${label} has no frames`);
  }
  const maxFrames = options.maxFrames ?? pageCount;
  if (!Number.isInteger(maxFrames) || maxFrames < 1) {
    throw new GifDecodeError('triangle retile_gif: maxFrames must be a positive integer');
  }
  const frameCount = Math.min(pageCount, maxFrames);
  const width = metadata.width ?? 0;
  const height = metadata.pageHeight ?? metadata.height ?? 0;
  if (width < 1 || height < 1) {
    throw new GifDecodeError(`triangle retile_gif: ${label} has an invalid frame size`);
  }

  const delays = Array.isArray(metadata.delay)
    ? metadata.delay
    : typeof metadata.delay === 'number'
      ? [metadata.delay]
      : [];

  const frames: DecodedGifFrame[] = [];
  for (let page = 0; page < frameCount; page += 1) {
    let png: Buffer;
    try {
      png = await sharp(bytes, { page, animated: false, failOn: 'error' }).ensureAlpha().png().toBuffer();
    } catch (error) {
      throw new GifDecodeError(
        `triangle retile_gif: ${label} frame ${page} could not be decoded (${(error as Error).message})`
      );
    }
    // Confirm PNG header so callers can trust the sequence fit path.
    if (png.byteLength < 8 || png[0] !== 0x89 || png[1] !== 0x50) {
      throw new GifDecodeError(`triangle retile_gif: ${label} frame ${page} did not encode as PNG`);
    }
    const info = PNG.sync.read(png);
    const delayRaw = delays[page] ?? delays[0] ?? 100;
    frames.push({
      png,
      delayMs: Number.isFinite(delayRaw) && delayRaw >= 0 ? delayRaw : 100,
      width: info.width,
      height: info.height
    });
  }

  return {
    frames,
    sourceFrameCount: pageCount,
    truncated: frameCount < pageCount,
    loop: typeof metadata.loop === 'number' && metadata.loop >= 0 ? metadata.loop : 0,
    width,
    height
  };
}
