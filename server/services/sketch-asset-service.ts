import {
  isHeicLikePhoto,
  isSupportedPhotoFile,
  PHOTO_UPLOAD_MAX_BYTES,
  unsupportedPhotoMessage
} from '../../shared/photo/index.js';
import {
  buildSketchAssetFilename,
  MAX_SKETCH_ASSET_BYTES,
  MAX_SKETCH_ASSET_COMPRESS_DIMENSION,
  MAX_SKETCH_ASSET_MB,
  readImageDimensions,
  type SketchAssetUploadResult
} from '../../shared/sketch.js';
import { NotFoundError, ValidationError } from '../errors.js';
import {
  buildSketchAssetRelativePath,
  deleteSketchAsset,
  readSketchAsset,
  writeSketchAsset
} from '../repositories/file-sketch-asset-repository.js';
import { normalizePhotoToPng } from './normalize-photo-service.js';
import { parsePhotoUpload } from './parse-photo-upload.js';
import { sketchService } from './sketch-service.js';

const STORED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

export const sketchAssetService = {
  async uploadAsset(sketchId: string, request: Request): Promise<SketchAssetUploadResult> {
    const sketch = await sketchService.getSketch(sketchId);

    if (!sketch) {
      throw new NotFoundError('Sketch not found.');
    }

    const upload = await parsePhotoUpload(request, { maxBytes: PHOTO_UPLOAD_MAX_BYTES });
    if (!isSupportedPhotoFile({ type: upload.mimeType, name: upload.filename })) {
      throw new ValidationError(unsupportedPhotoMessage());
    }

    let buffer = upload.buffer;
    let mimeType = upload.mimeType;
    let filename = upload.filename;

    if (isHeicLikePhoto({ type: upload.mimeType, name: upload.filename })) {
      const normalized = await normalizePhotoToPng(upload.buffer, {
        fileName: upload.filename,
        mimeType: upload.mimeType,
        maxBytes: MAX_SKETCH_ASSET_BYTES,
        maxEdge: MAX_SKETCH_ASSET_COMPRESS_DIMENSION
      });
      buffer = normalized.png;
      mimeType = 'image/png';
      filename = buildSketchAssetFilename(upload.filename, mimeType);
    } else if (!STORED_MIME_TYPES.has(mimeType)) {
      throw new ValidationError(unsupportedPhotoMessage());
    } else if (buffer.byteLength > MAX_SKETCH_ASSET_BYTES) {
      throw new ValidationError(
        `Image must be ${MAX_SKETCH_ASSET_MB}MB or smaller. Compress the file before uploading.`
      );
    }

    const { width, height } = readImageDimensions(buffer, mimeType);
    const path = await writeSketchAsset(sketchId, filename, buffer, mimeType);

    return {
      path,
      width,
      height,
      mimeType: mimeType as SketchAssetUploadResult['mimeType'],
      sizeBytes: buffer.length
    };
  },

  async getAsset(sketchId: string, filename: string): Promise<{ buffer: Buffer; mimeType: string }> {
    const sketch = await sketchService.getSketch(sketchId);

    if (!sketch) {
      throw new NotFoundError('Sketch not found.');
    }

    try {
      const buffer = await readSketchAsset(sketchId, filename);
      const extension = filename.split('.').pop()?.toLowerCase();
      const mimeType =
        extension === 'jpg' || extension === 'jpeg'
          ? 'image/jpeg'
          : extension === 'webp'
            ? 'image/webp'
            : 'image/png';

      return { buffer, mimeType };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        throw new NotFoundError('Asset not found.');
      }

      throw error;
    }
  },

  async deleteAsset(sketchId: string, filename: string): Promise<void> {
    const sketch = await sketchService.getSketch(sketchId);

    if (!sketch) {
      throw new NotFoundError('Sketch not found.');
    }

    try {
      await deleteSketchAsset(sketchId, filename);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        throw new NotFoundError('Asset not found.');
      }

      throw error;
    }
  },

  buildRelativePath(sketchId: string, filename: string): string {
    return buildSketchAssetRelativePath(sketchId, filename);
  }
};
