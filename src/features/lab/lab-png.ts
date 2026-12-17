import { normalizePhotoToPngDataUri } from '@/lib/normalize-photo';

/** Convert a picked photo into a recipe PNG data URI (≤512 KiB / ≤1024 edge). */
export async function readLabPng(file: File): Promise<string> {
  return normalizePhotoToPngDataUri(file);
}
