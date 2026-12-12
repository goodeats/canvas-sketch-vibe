import { z } from 'zod';
import type { CampaignIncomingLink } from './campaigns.js';

/** Sell-side artwork catalog (PAT-182). A roll is the artwork; nothing here copies its identity. */

export const ARTWORKS_PATH = '/artworks';
export const ARTWORK_CURATION_NOTES_MAX = 4000;

export function artworkPath(rollId: string): string {
  return `${ARTWORKS_PATH}/${encodeURIComponent(rollId)}`;
}

export interface ArtworkVariant {
  id: string;
  rollId: string;
  label: string;
  pixelWidth: number;
  pixelHeight: number;
  aspectRatio: string;
  printSize: string;
  dpi: number | null;
  createdAt: string;
  updatedAt: string;
}

/** One roll as the catalog lists it. Provenance comes from the roll row itself. */
export interface ArtworkSummary {
  id: string;
  recipe: string;
  revision: number;
  seed: string;
  engineVersion: string;
  itemCount: number;
  pngWidth: number;
  canvasWidth: number;
  canvasHeight: number;
  curationNotes: string;
  createdAt: string;
  variants: ArtworkVariant[];
}

export interface ArtworkCollection {
  id: string;
  name: string;
  description: string;
  tags: string[];
  keywords: string[];
}

export interface ArtworkOffer {
  id: string;
  name: string;
  format: 'digital' | 'physical';
  license: 'personal' | 'commercial';
  basePriceCents: number | null;
  currency: string;
}

export interface ArtworkPublication {
  id: string;
  type: 'sale' | 'promo';
  channel: string;
  status: 'draft' | 'live' | 'paused' | 'removed';
  url: string | null;
  publishedAt: string | null;
  priceCents: number | null;
  netCents: number | null;
}

export interface ArtworkDetail extends ArtworkSummary {
  /** The recipe JSON exactly as saved; displayed as provenance, never copied into a selling table. */
  recipeJson: unknown;
  collections: ArtworkCollection[];
  offers: ArtworkOffer[];
  publications: ArtworkPublication[];
  /** Campaign variants that feature this roll (PAT-228). */
  campaigns: CampaignIncomingLink[];
}

export interface ArtworkVariantInput {
  label: string;
  pixelWidth: number;
  pixelHeight: number;
  aspectRatio: string;
  printSize: string;
  dpi: number | null;
}

export class ArtworkInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ArtworkInputError';
  }
}

/** What a detail-page form action returns. Errors keep the entered values and show a message. */
export interface ArtworkActionResult {
  ok: boolean;
  message: string;
}

/** Server entry points the artwork routes call. Validation happens server-side. */
export interface ArtworksApi {
  list(): ArtworkSummary[];
  find(rollId: string): ArtworkDetail | null;
  saveCurationNotes(rollId: string, value: unknown): ArtworkDetail;
  addVariant(rollId: string, form: Record<string, unknown>): ArtworkDetail;
  deleteVariant(rollId: string, variantId: string): ArtworkDetail;
}

const optionalDpi = z.preprocess(
  (value) => (value === '' || value === undefined || value === null ? undefined : value),
  z.coerce.number().int().min(1).max(100000).optional()
);

const variantForm = z.object({
  label: z.string().trim().max(80).default(''),
  pixelWidth: z.coerce.number().int().min(1).max(100000),
  pixelHeight: z.coerce.number().int().min(1).max(100000),
  aspectRatio: z.string().trim().max(40).default(''),
  printSize: z.string().trim().max(80).default(''),
  dpi: optionalDpi
});

/** Parse the hand-entered variant form. Missing pixel dimensions are a clear 400, not a NaN row. */
export function parseArtworkVariantInput(input: Record<string, unknown>): ArtworkVariantInput {
  const parsed = variantForm.safeParse(input);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const field = issue?.path.map(String).join('.') || 'variant';
    throw new ArtworkInputError(`${field}: ${issue?.message ?? 'invalid value'}`);
  }
  return {
    label: parsed.data.label,
    pixelWidth: parsed.data.pixelWidth,
    pixelHeight: parsed.data.pixelHeight,
    aspectRatio: parsed.data.aspectRatio,
    printSize: parsed.data.printSize,
    dpi: parsed.data.dpi ?? null
  };
}

/** Curation notes are free text, capped so a pasted novel cannot bloat the roll row. */
export function parseCurationNotes(value: unknown): string {
  const parsed = z
    .string()
    .max(ARTWORK_CURATION_NOTES_MAX)
    .safeParse(value ?? '');
  if (!parsed.success) {
    throw new ArtworkInputError(`Curation notes must be ${ARTWORK_CURATION_NOTES_MAX} characters or fewer.`);
  }
  return parsed.data;
}

/** Short catalog label: the variant's own label, else its pixel size, else "Variant". */
export function variantLabel(variant: ArtworkVariant): string {
  if (variant.label) return variant.label;
  if (variant.pixelWidth > 0 && variant.pixelHeight > 0) {
    return `${variant.pixelWidth}×${variant.pixelHeight}`;
  }
  return 'Variant';
}

/** One-line summary used on the catalog card. */
export function variantSummary(variants: ArtworkVariant[]): string {
  if (variants.length === 0) return 'No file variants yet';
  if (variants.length === 1) return `1 variant · ${variantLabel(variants[0])}`;
  return `${variants.length} variants · ${variantLabel(variants[0])} +${variants.length - 1}`;
}
