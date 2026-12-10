import { Readable } from 'node:stream';
import type { ReadableStream as NodeWebReadableStream } from 'node:stream/web';
import Busboy from 'busboy';
import {
  MAX_SKETCH_ASSET_BYTES,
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
import { sketchService } from './sketch-service.js';

const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

interface ParsedUpload {
  buffer: Buffer;
  filename: string;
  mimeType: string;
}

function parseMultipartUpload(request: Request): Promise<ParsedUpload> {
  return new Promise((resolve, reject) => {
    const contentType = request.headers.get('content-type');
    if (!contentType || !request.body) {
      reject(new ValidationError('Missing file upload.'));
      return;
    }

    const busboy = Busboy({
      headers: { 'content-type': contentType },
      limits: {
        files: 1,
        fileSize: MAX_SKETCH_ASSET_BYTES
      }
    });

    let buffer: Buffer | null = null;
    let filename = '';
    let mimeType = '';
    let limitReached = false;

    busboy.on('file', (_field, stream, info) => {
      filename = info.filename ?? '';
      mimeType = info.mimeType;
      const chunks: Buffer[] = [];

      stream.on('data', (chunk: Buffer) => {
        chunks.push(chunk);
      });

      stream.on('limit', () => {
        limitReached = true;
      });

      stream.on('end', () => {
        if (!limitReached) {
          buffer = Buffer.concat(chunks);
        }
      });
    });

    busboy.on('error', (error) => {
      reject(error);
    });

    busboy.on('finish', () => {
      if (limitReached) {
        reject(
          new ValidationError(
            `Image must be ${MAX_SKETCH_ASSET_MB}MB or smaller. Compress the file before uploading.`
          )
        );
        return;
      }

      if (!buffer || !filename.trim()) {
        reject(new ValidationError('Missing file upload.'));
        return;
      }

      resolve({ buffer, filename, mimeType });
    });

    Readable.fromWeb(request.body as NodeWebReadableStream).pipe(busboy);
  });
}

function validateMimeType(mimeType: string): asserts mimeType is SketchAssetUploadResult['mimeType'] {
  if (!ALLOWED_MIME_TYPES.has(mimeType)) {
    throw new ValidationError('Only JPEG, PNG, and WebP images are supported.');
  }
}

export const sketchAssetService = {
  async uploadAsset(sketchId: string, request: Request): Promise<SketchAssetUploadResult> {
    const sketch = await sketchService.getSketch(sketchId);

    if (!sketch) {
      throw new NotFoundError('Sketch not found.');
    }

    const upload = await parseMultipartUpload(request);
    validateMimeType(upload.mimeType);

    const { width, height } = readImageDimensions(upload.buffer, upload.mimeType);
    const path = await writeSketchAsset(sketchId, upload.filename, upload.buffer, upload.mimeType);

    return {
      path,
      width,
      height,
      mimeType: upload.mimeType,
      sizeBytes: upload.buffer.length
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
