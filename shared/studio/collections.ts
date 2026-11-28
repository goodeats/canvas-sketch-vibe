import { z } from 'zod';

/** Studio collections (PAT-183): a style series with tags and listing SEO keywords. */
export const COLLECTIONS_PATH = '/collections';

export const COLLECTION_NAME_MAX = 80;
export const COLLECTION_DESCRIPTION_MAX = 2000;
export const COLLECTION_TAGS_MAX = 20;
export const COLLECTION_TAG_MAX = 40;
export const COLLECTION_KEYWORDS_MAX = 30;
export const COLLECTION_KEYWORD_MAX = 60;

export function collectionPath(collectionId: string): string {
  return `${COLLECTIONS_PATH}/${encodeURIComponent(collectionId)}`;
}

/** A collection as the index lists it. */
export interface CollectionSummary {
  id: string;
  name: string;
  description: string;
  tags: string[];
  keywords: string[];
  artworkCount: number;
  createdAt: string;
  updatedAt: string;
}

/** One roll in a collection, enough to show a thumbnail and link to the artwork. */
export interface CollectionArtwork {
  id: string;
  recipe: string;
  revision: number;
  seed: string;
  engineVersion: string;
  pngWidth: number;
  canvasWidth: number;
  canvasHeight: number;
  createdAt: string;
}

export interface CollectionDetail extends CollectionSummary {
  artworks: CollectionArtwork[];
}

/** The hand-entered fields on the collection form. Empty tag/keyword lists are valid. */
export interface CollectionInput {
  name: string;
  description: string;
  tags: string[];
  keywords: string[];
}

export class CollectionInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CollectionInputError';
  }
}

/** What a collection form action returns. Errors keep the entered values and show a message. */
export interface CollectionActionResult {
  ok: boolean;
  message: string;
}

/** Server entry points the collection and artwork routes call. Validation happens server-side. */
export interface CollectionsApi {
  list(): CollectionSummary[];
  find(collectionId: string): CollectionDetail | null;
  create(form: Record<string, unknown>): CollectionDetail;
  update(collectionId: string, form: Record<string, unknown>): CollectionDetail;
  delete(collectionId: string): void;
  addArtwork(collectionId: string, rollId: string): CollectionDetail;
  removeArtwork(collectionId: string, rollId: string): CollectionDetail;
}

const nameSchema = z
  .string()
  .trim()
  .min(1, 'Name is required.')
  .max(COLLECTION_NAME_MAX, `Name must be ${COLLECTION_NAME_MAX} characters or fewer.`);

const descriptionSchema = z
  .string()
  .trim()
  .max(COLLECTION_DESCRIPTION_MAX, `Description must be ${COLLECTION_DESCRIPTION_MAX} characters or fewer.`)
  .default('');

/**
 * Parse a comma- or newline-separated free-text list. Tags and keywords are entered by hand;
 * blank input is an empty list, never an error. Duplicates (case-insensitive) collapse.
 */
export function parseCollectionList(
  value: unknown,
  options: { label: string; maxItems: number; maxLength: number }
): string[] {
  const raw = typeof value === 'string' ? value : Array.isArray(value) ? value.join('\n') : '';
  const seen = new Set<string>();
  const items: string[] = [];
  for (const part of raw.split(/[,\n]+/)) {
    const item = part.trim().replace(/\s+/g, ' ');
    if (!item) continue;
    if (item.length > options.maxLength) {
      throw new CollectionInputError(
        `Each ${options.label.toLowerCase()} must be ${options.maxLength} characters or fewer.`
      );
    }
    const key = item.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    items.push(item);
  }
  if (items.length > options.maxItems) {
    throw new CollectionInputError(`Use ${options.maxItems} ${options.label.toLowerCase()} or fewer.`);
  }
  return items;
}

/** Parse the create/edit form. Missing name is a clear 400-style message, not a blank row. */
export function parseCollectionInput(input: Record<string, unknown>): CollectionInput {
  const name = nameSchema.safeParse(input.name ?? '');
  if (!name.success) {
    throw new CollectionInputError(name.error.issues[0]?.message ?? 'Name is required.');
  }
  const description = descriptionSchema.safeParse(input.description ?? '');
  if (!description.success) {
    throw new CollectionInputError(description.error.issues[0]?.message ?? 'Description is too long.');
  }
  return {
    name: name.data,
    description: description.data,
    tags: parseCollectionList(input.tags, {
      label: 'Tags',
      maxItems: COLLECTION_TAGS_MAX,
      maxLength: COLLECTION_TAG_MAX
    }),
    keywords: parseCollectionList(input.keywords, {
      label: 'Keywords',
      maxItems: COLLECTION_KEYWORDS_MAX,
      maxLength: COLLECTION_KEYWORD_MAX
    })
  };
}

/** A required collection id from a form field. */
export function parseCollectionId(value: unknown): string {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new CollectionInputError('Choose a collection.');
  }
  return value.trim();
}

/** A required roll id from a form field. */
export function parseCollectionRollId(value: unknown): string {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new CollectionInputError('Choose an artwork.');
  }
  return value.trim();
}

/** Textarea/input default for a hand-entered list. */
export function collectionListText(items: string[]): string {
  return items.join(', ');
}

/** Short count label used on cards and detail headers. */
export function collectionArtworkCount(count: number): string {
  return `${count} ${count === 1 ? 'artwork' : 'artworks'}`;
}
