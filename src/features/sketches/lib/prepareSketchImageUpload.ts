import imageCompression from 'browser-image-compression';
import {
  MAX_SKETCH_ASSET_BYTES,
  MAX_SKETCH_ASSET_COMPRESS_DIMENSION,
  MAX_SKETCH_ASSET_MB
} from '@shared/sketch';

export interface PrepareSketchImageUploadResult {
  file: File;
  compressed: boolean;
  originalBytes: number;
  finalBytes: number;
}

/** Skip re-encoding tiny files that already fit the upload budget. */
export function shouldCompressSketchImage(fileSize: number): boolean {
  return fileSize > MAX_SKETCH_ASSET_BYTES;
}

export function formatSketchImageBytes(bytes: number): string {
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }

  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function sketchImageTooLargeError(): string {
  return `Image could not be compressed below ${MAX_SKETCH_ASSET_MB}MB. Try a smaller file or lower resolution.`;
}

/**
 * Compress oversized images in the browser before upload (same approach as epic-web profile photo).
 * Files already under the limit are passed through unchanged.
 */
export async function prepareSketchImageForUpload(
  file: File,
  signal?: AbortSignal
): Promise<PrepareSketchImageUploadResult> {
  const originalBytes = file.size;

  if (!shouldCompressSketchImage(originalBytes)) {
    return {
      file,
      compressed: false,
      originalBytes,
      finalBytes: originalBytes
    };
  }

  const compressedFile = await imageCompression(file, {
    maxSizeMB: MAX_SKETCH_ASSET_MB,
    maxWidthOrHeight: MAX_SKETCH_ASSET_COMPRESS_DIMENSION,
    useWebWorker: true,
    signal
  });

  if (compressedFile.size > MAX_SKETCH_ASSET_BYTES) {
    throw new Error(sketchImageTooLargeError());
  }

  return {
    file: compressedFile,
    compressed: true,
    originalBytes,
    finalBytes: compressedFile.size
  };
}
