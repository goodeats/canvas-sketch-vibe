/** MIME types the photo pipeline accepts before converting to PNG. */
export const PHOTO_MIME_TYPES = [
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/heic',
  'image/heif'
] as const;

export type PhotoMimeType = (typeof PHOTO_MIME_TYPES)[number];

/** Extensions accepted when the browser reports an empty or generic MIME type. */
export const PHOTO_EXTENSIONS = ['.png', '.jpg', '.jpeg', '.webp', '.heic', '.heif'] as const;

/** `<input accept>` value for every photo picker in the app. */
export const PHOTO_FILE_ACCEPT = [
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/heic',
  'image/heif',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.heic',
  '.heif'
].join(',');

const PHOTO_MIME_SET = new Set<string>(PHOTO_MIME_TYPES);
const GENERIC_MIME_TYPES = new Set(['', 'application/octet-stream']);

export function photoExtension(fileName: string): string {
  const base = fileName.split(/[/\\]/).pop()?.trim() ?? '';
  const dot = base.lastIndexOf('.');
  if (dot < 0) return '';
  return base.slice(dot).toLowerCase();
}

export function isPhotoExtension(fileName: string): boolean {
  return (PHOTO_EXTENSIONS as readonly string[]).includes(photoExtension(fileName));
}

export function isHeicLikePhoto(file: { type: string; name: string }): boolean {
  const type = file.type.toLowerCase();
  if (type === 'image/heic' || type === 'image/heif') return true;
  if (!GENERIC_MIME_TYPES.has(type)) return false;
  const extension = photoExtension(file.name);
  return extension === '.heic' || extension === '.heif';
}

/**
 * True when the file is a supported photo by MIME, or by extension when the
 * browser left `type` empty / `application/octet-stream` (common for iOS HEIC).
 */
export function isSupportedPhotoFile(file: { type: string; name: string }): boolean {
  const type = file.type.toLowerCase();
  if (PHOTO_MIME_SET.has(type)) return true;
  if (!GENERIC_MIME_TYPES.has(type)) return false;
  return isPhotoExtension(file.name);
}

/** Short UI copy when the picker rejected the file before decode. */
export function unsupportedPhotoMessage(): string {
  return 'Choose a photo (HEIC, JPEG, WebP, or PNG).';
}

/** Short UI copy while the shared pipeline is converting / resizing. */
export function convertingPhotoMessage(): string {
  return 'Converting photo…';
}

/** Short UI copy when decode/fit fails for a corrupt or unreadable file. */
export function unreadablePhotoMessage(): string {
  return 'Could not read that photo. Try another image.';
}
