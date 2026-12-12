import { Readable } from 'node:stream';
import type { ReadableStream as NodeWebReadableStream } from 'node:stream/web';
import Busboy from 'busboy';
import { PHOTO_UPLOAD_MAX_BYTES, PHOTO_UPLOAD_MAX_MB } from '../../shared/photo/index.js';
import { ValidationError } from '../errors.js';

export interface ParsedPhotoUpload {
  buffer: Buffer;
  filename: string;
  mimeType: string;
  maxBytes?: number;
  maxEdge?: number;
}

function parsePositiveInt(value: unknown): number | undefined {
  if (typeof value !== 'string' || value.trim() === '') return undefined;
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 1) return undefined;
  return Math.floor(parsed);
}

/** Parse a single multipart file field for the Lab / sketch photo normalize path. */
export function parsePhotoUpload(
  request: Request,
  options: { maxBytes?: number } = {}
): Promise<ParsedPhotoUpload> {
  const maxBytes = options.maxBytes ?? PHOTO_UPLOAD_MAX_BYTES;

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
        fields: 8,
        fileSize: maxBytes
      }
    });

    let buffer: Buffer | null = null;
    let filename = '';
    let mimeType = '';
    let limitReached = false;
    let requestedMaxBytes: number | undefined;
    let requestedMaxEdge: number | undefined;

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

    busboy.on('field', (name, value) => {
      if (name === 'maxBytes') requestedMaxBytes = parsePositiveInt(value);
      if (name === 'maxEdge') requestedMaxEdge = parsePositiveInt(value);
    });

    busboy.on('error', (error) => {
      reject(error);
    });

    busboy.on('finish', () => {
      if (limitReached) {
        reject(new ValidationError(`Photo must be ${PHOTO_UPLOAD_MAX_MB}MB or smaller before conversion.`));
        return;
      }

      if (!buffer || !filename.trim()) {
        reject(new ValidationError('Missing file upload.'));
        return;
      }

      resolve({
        buffer,
        filename,
        mimeType,
        maxBytes: requestedMaxBytes,
        maxEdge: requestedMaxEdge
      });
    });

    Readable.fromWeb(request.body as NodeWebReadableStream).pipe(busboy);
  });
}
