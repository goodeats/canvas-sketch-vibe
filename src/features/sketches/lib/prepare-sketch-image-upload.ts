import { isHeicLikePhoto, isSupportedPhotoFile, unsupportedPhotoMessage } from '@shared/photo';
import type { SketchSourceImage } from '@shared/sketch';
import {
  buildSketchAssetFilename,
  MAX_SKETCH_ASSET_BYTES,
  MAX_SKETCH_ASSET_COMPRESS_DIMENSION,
  MAX_SKETCH_ASSET_MB
} from '@shared/sketch';
import imageCompression from 'browser-image-compression';
import { normalizePhotoToPngFile } from '@/lib/normalize-photo';

export interface PrepareSketchImageUploadResult {
  file: File;
  compressed: boolean;
  originalBytes: number;
  finalBytes: number;
  originalFileName: string;
  uploadFileName: string;
}

/** Skip re-encoding tiny files that already fit the upload budget. */
export function shouldCompressSketchImage(fileSize: number): boolean {
  return fileSize > MAX_SKETCH_ASSET_BYTES;
}

export function sketchImageTooLargeError(): string {
  return `Image could not be compressed below ${MAX_SKETCH_ASSET_MB}MB. Try a smaller file or lower resolution.`;
}

export function normalizeOriginalFileName(fileName: string): string {
  const trimmed = fileName.trim();
  return trimmed.length > 0 ? trimmed : 'image';
}

export function withUploadFileName(source: File, originalFile: File): File {
  const mimeType = source.type || originalFile.type || 'image/jpeg';
  const uploadFileName = buildSketchAssetFilename(originalFile.name, mimeType);

  if (source.name === uploadFileName) {
    return source;
  }

  return new File([source], uploadFileName, {
    type: mimeType,
    lastModified: source.lastModified || originalFile.lastModified
  });
}

/**
 * Compress oversized images in the browser before upload (same approach as epic-web profile photo).
 * HEIC/HEIF is converted to PNG first via the shared photo pipeline.
 * Preserves the original filename stem and records upload metadata for the layer entry.
 */
export async function prepareSketchImageForUpload(
  file: File,
  signal?: AbortSignal
): Promise<PrepareSketchImageUploadResult> {
  if (!isSupportedPhotoFile(file)) {
    throw new Error(unsupportedPhotoMessage());
  }

  const originalFileName = normalizeOriginalFileName(file.name);
  const originalBytes = file.size;
  let working = file;
  let converted = false;

  if (isHeicLikePhoto(file)) {
    working = await normalizePhotoToPngFile(file, {
      maxBytes: MAX_SKETCH_ASSET_BYTES,
      maxEdge: MAX_SKETCH_ASSET_COMPRESS_DIMENSION
    });
    converted = true;
  }

  if (!shouldCompressSketchImage(working.size)) {
    const uploadFile = withUploadFileName(working, file);
    return {
      file: uploadFile,
      compressed: converted,
      originalBytes,
      finalBytes: uploadFile.size,
      originalFileName,
      uploadFileName: uploadFile.name
    };
  }

  const compressedFile = await imageCompression(working, {
    maxSizeMB: MAX_SKETCH_ASSET_MB,
    maxWidthOrHeight: MAX_SKETCH_ASSET_COMPRESS_DIMENSION,
    useWebWorker: true,
    signal
  });

  const uploadFile = withUploadFileName(compressedFile, file);

  if (uploadFile.size > MAX_SKETCH_ASSET_BYTES) {
    throw new Error(sketchImageTooLargeError());
  }

  return {
    file: uploadFile,
    compressed: true,
    originalBytes,
    finalBytes: uploadFile.size,
    originalFileName,
    uploadFileName: uploadFile.name
  };
}

export function buildLayerSourceImageUpload(
  uploaded: SketchSourceImage,
  prepared: Pick<
    PrepareSketchImageUploadResult,
    'originalFileName' | 'originalBytes' | 'finalBytes' | 'compressed'
  >
): SketchSourceImage {
  return {
    ...uploaded,
    originalFileName: prepared.originalFileName,
    originalBytes: prepared.originalBytes,
    sizeBytes: uploaded.sizeBytes ?? prepared.finalBytes,
    compressed: prepared.compressed,
    uploadedAt: new Date().toISOString()
  };
}
