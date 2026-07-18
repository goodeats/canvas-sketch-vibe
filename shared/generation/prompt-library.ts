import { mimeTypeToImageExtension } from '../sketch/sketch-asset-filename.js';

export interface PromptLibraryItem {
  id: string;
  name: string;
  slug: string;
  prompt: string;
  modelId: string;
  providerId: string;
  starred: boolean;
  filename: string;
  width: number;
  height: number;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
  updatedAt: string;
}

export interface PromptLibraryListResponse {
  items: PromptLibraryItem[];
}

export interface UpdatePromptLibraryItemInput {
  name?: string;
  starred?: boolean;
}

/** Hyphenated slug for on-disk filenames and display names. */
export function slugifyPromptLibraryName(input: string): string {
  return (
    input
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 80) || 'prompt-image'
  );
}

export function buildDefaultPromptLibraryName(prompt: string): string {
  const firstLine = prompt.trim().split('\n')[0]?.trim() ?? '';
  return slugifyPromptLibraryName(firstLine || 'prompt-image');
}

export function buildPromptLibraryFilename(slug: string, mimeType: string): string {
  const extension = mimeTypeToImageExtension(mimeType);
  return `${slugifyPromptLibraryName(slug)}.${extension}`;
}

export function dedupePromptLibraryFilename(filename: string, taken: ReadonlySet<string>): string {
  if (!taken.has(filename)) {
    return filename;
  }

  const dot = filename.lastIndexOf('.');
  const stem = dot > 0 ? filename.slice(0, dot) : filename;
  const extension = dot > 0 ? filename.slice(dot) : '';

  for (let index = 2; index < 10_000; index += 1) {
    const candidate = `${stem}-${index}${extension}`;
    if (!taken.has(candidate)) {
      return candidate;
    }
  }

  return `${stem}-${Date.now()}${extension}`;
}

export function promptLibraryAssetUrl(filename: string): string {
  return `/api/generation/library/assets/${encodeURIComponent(filename)}`;
}
