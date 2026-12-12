import {
  dimensionsForMaxEdge,
  isHeicLikePhoto,
  isSupportedPhotoFile,
  nextMaxEdge,
  PHOTO_FIT_MAX_ATTEMPTS,
  PHOTO_UPLOAD_MAX_BYTES,
  PHOTO_UPLOAD_MAX_MB,
  RECIPE_PNG_MAX_BYTES,
  RECIPE_PNG_MAX_EDGE,
  unreadablePhotoMessage,
  unsupportedPhotoMessage
} from '@shared/photo';

export interface NormalizePhotoClientOptions {
  maxBytes?: number;
  maxEdge?: number;
  /** When browser decode fails for HEIC, POST to this Lab endpoint. */
  serverFallbackUrl?: string;
}

export { convertingPhotoMessage, PHOTO_FILE_ACCEPT } from '@shared/photo';

function assertPhotoBudget(file: File): void {
  if (!isSupportedPhotoFile(file)) {
    throw new Error(unsupportedPhotoMessage());
  }
  if (file.size > PHOTO_UPLOAD_MAX_BYTES) {
    throw new Error(`Photo must be ${PHOTO_UPLOAD_MAX_MB}MB or smaller before conversion.`);
  }
}

async function decodeBitmap(file: File): Promise<ImageBitmap> {
  if (typeof createImageBitmap === 'function') {
    try {
      return await createImageBitmap(file, { imageOrientation: 'from-image' });
    } catch {
      // Fall through to HTMLImageElement (or server HEIC fallback).
    }
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error(unreadablePhotoMessage()));
      element.src = objectUrl;
    });
    return await createImageBitmap(image);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function canvasToPngBlob(source: CanvasImageSource, width: number, height: number): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) {
    return Promise.reject(new Error(unreadablePhotoMessage()));
  }
  context.clearRect(0, 0, width, height);
  context.drawImage(source, 0, 0, width, height);

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error(unreadablePhotoMessage()));
        return;
      }
      resolve(blob);
    }, 'image/png');
  });
}

async function fitBitmapToPngDataUri(
  bitmap: ImageBitmap,
  maxBytes: number,
  maxEdge: number
): Promise<string> {
  let edge = Math.min(maxEdge, Math.max(bitmap.width, bitmap.height));

  for (let attempt = 0; attempt < PHOTO_FIT_MAX_ATTEMPTS; attempt += 1) {
    const dims = dimensionsForMaxEdge(bitmap.width, bitmap.height, edge);
    const blob = await canvasToPngBlob(bitmap, dims.width, dims.height);
    if (blob.size <= maxBytes && dims.width <= maxEdge && dims.height <= maxEdge) {
      return blobToPngDataUri(blob);
    }
    const next = nextMaxEdge(edge);
    if (next === null) break;
    edge = next;
  }

  throw new Error(
    `Could not fit that photo within ${maxEdge}×${maxEdge} px and ${Math.round(maxBytes / 1024)} KiB.`
  );
}

function blobToPngDataUri(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const value = reader.result;
      const comma = typeof value === 'string' ? value.indexOf(',') : -1;
      if (typeof value !== 'string' || comma < 0) {
        reject(new Error(unreadablePhotoMessage()));
        return;
      }
      resolve(`data:image/png;base64,${value.slice(comma + 1)}`);
    };
    reader.onerror = () => reject(new Error(unreadablePhotoMessage()));
    reader.readAsDataURL(blob);
  });
}

async function normalizeViaServer(
  file: File,
  url: string,
  maxBytes: number,
  maxEdge: number
): Promise<string> {
  const body = new FormData();
  body.append('file', file, file.name || 'photo.heic');
  body.append('maxBytes', String(maxBytes));
  body.append('maxEdge', String(maxEdge));
  const response = await fetch(url, { method: 'POST', body, credentials: 'same-origin' });
  const payload = (await response.json().catch(() => null)) as { uri?: string; message?: string } | null;
  if (!response.ok || !payload?.uri) {
    throw new Error(payload?.message ?? unreadablePhotoMessage());
  }
  return payload.uri;
}

/**
 * Convert any supported phone/desktop photo into a recipe PNG data URI.
 * Prefer in-browser decode (iOS Safari handles HEIC natively); fall back to
 * `/api/lab/normalize-image` for desktop HEIC.
 */
export async function normalizePhotoToPngDataUri(
  file: File,
  options: NormalizePhotoClientOptions = {}
): Promise<string> {
  assertPhotoBudget(file);
  const maxBytes = options.maxBytes ?? RECIPE_PNG_MAX_BYTES;
  const maxEdge = options.maxEdge ?? RECIPE_PNG_MAX_EDGE;
  const serverFallbackUrl = options.serverFallbackUrl ?? '/api/lab/normalize-image';

  try {
    const bitmap = await decodeBitmap(file);
    try {
      return await fitBitmapToPngDataUri(bitmap, maxBytes, maxEdge);
    } finally {
      bitmap.close();
    }
  } catch (error) {
    if (isHeicLikePhoto(file)) {
      return normalizeViaServer(file, serverFallbackUrl, maxBytes, maxEdge);
    }
    if (error instanceof Error && error.message) throw error;
    throw new Error(unreadablePhotoMessage());
  }
}

/** Convert a photo to a PNG `File` for sketch asset upload (HEIC → PNG). */
export async function normalizePhotoToPngFile(
  file: File,
  options: NormalizePhotoClientOptions = {}
): Promise<File> {
  const uri = await normalizePhotoToPngDataUri(file, options);
  const comma = uri.indexOf(',');
  const binary = atob(uri.slice(comma + 1));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  const stem = file.name.replace(/\.[^.]+$/, '') || 'photo';
  return new File([bytes], `${stem}.png`, {
    type: 'image/png',
    lastModified: file.lastModified
  });
}
