import { z } from 'zod';
import type { CampaignSummary } from './campaigns.js';
import type { PublicationSummary } from './publications.js';

/** Studio offers (PAT-184): a sellable pack of one or more rolls. Price is stored, never charged. */
export const OFFERS_PATH = '/offers';

export const OFFER_NAME_MAX = 80;
export const OFFER_DESCRIPTION_MAX = 2000;
export const OFFER_SIZE_SET_MAX = 20;
export const OFFER_SIZE_MAX = 40;

export const OFFER_FORMATS = ['digital', 'physical'] as const;
export type OfferFormat = (typeof OFFER_FORMATS)[number];

export const OFFER_LICENSES = ['personal', 'commercial'] as const;
export type OfferLicense = (typeof OFFER_LICENSES)[number];

/** Optional markers for a future physical / CPSC review. Unused for digital packs. */
export const OFFER_COMPLIANCE_STATUSES = ['not_started', 'pending_review', 'cleared'] as const;
export type OfferComplianceStatus = (typeof OFFER_COMPLIANCE_STATUSES)[number];

export const OFFER_COMPLIANCE_LABELS: Record<OfferComplianceStatus, string> = {
  not_started: 'Not started',
  pending_review: 'Pending review',
  cleared: 'Cleared'
};

export function offerPath(offerId: string): string {
  return `${OFFERS_PATH}/${encodeURIComponent(offerId)}`;
}

/** An offer as the index lists it. */
export interface OfferSummary {
  id: string;
  name: string;
  description: string;
  format: OfferFormat;
  license: OfferLicense;
  sizeSet: string[];
  complianceStatus: OfferComplianceStatus | null;
  basePriceCents: number | null;
  currency: string;
  artworkCount: number;
  createdAt: string;
  updatedAt: string;
}

/** One roll in an offer, enough to show a thumbnail and link to the artwork. */
export interface OfferArtwork {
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

export interface OfferDetail extends OfferSummary {
  artworks: OfferArtwork[];
  /** Channel listings and promos that publish or advertise this offer. */
  publications: PublicationSummary[];
  /** Campaigns that test this offer (PAT-228). */
  campaigns: CampaignSummary[];
}

/** The hand-entered fields on the offer form. */
export interface OfferInput {
  name: string;
  description: string;
  format: OfferFormat;
  license: OfferLicense;
  sizeSet: string[];
  complianceStatus: OfferComplianceStatus | null;
  basePriceCents: number | null;
  currency: string;
}

export class OfferInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'OfferInputError';
  }
}

/** What an offer form action returns. Errors keep the entered values and show a message. */
export interface OfferActionResult {
  ok: boolean;
  message: string;
}

/** Server entry points the offer and artwork routes call. Validation happens server-side. */
export interface OffersApi {
  list(): OfferSummary[];
  find(offerId: string): OfferDetail | null;
  create(form: Record<string, unknown>): OfferDetail;
  update(offerId: string, form: Record<string, unknown>): OfferDetail;
  delete(offerId: string): void;
  addArtwork(offerId: string, rollId: string): OfferDetail;
  removeArtwork(offerId: string, rollId: string): OfferDetail;
}

const nameSchema = z
  .string()
  .trim()
  .min(1, 'Name is required.')
  .max(OFFER_NAME_MAX, `Name must be ${OFFER_NAME_MAX} characters or fewer.`);

const descriptionSchema = z
  .string()
  .trim()
  .max(OFFER_DESCRIPTION_MAX, `Description must be ${OFFER_DESCRIPTION_MAX} characters or fewer.`)
  .default('');

const formatSchema = z.enum(OFFER_FORMATS);
const licenseSchema = z.enum(OFFER_LICENSES);

/**
 * Parse a comma- or newline-separated size list. Blank input is an empty list.
 * Duplicates (case-insensitive) collapse.
 */
export function parseOfferSizeSet(value: unknown): string[] {
  const raw = typeof value === 'string' ? value : Array.isArray(value) ? value.join('\n') : '';
  const seen = new Set<string>();
  const items: string[] = [];
  for (const part of raw.split(/[,\n]+/)) {
    const item = part.trim().replace(/\s+/g, ' ');
    if (!item) continue;
    if (item.length > OFFER_SIZE_MAX) {
      throw new OfferInputError(`Each size must be ${OFFER_SIZE_MAX} characters or fewer.`);
    }
    const key = item.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    items.push(item);
  }
  if (items.length > OFFER_SIZE_SET_MAX) {
    throw new OfferInputError(`Use ${OFFER_SIZE_SET_MAX} sizes or fewer.`);
  }
  return items;
}

/**
 * Parse a dollar amount into integer cents. Blank is null (no price set).
 * Accepts whole dollars or up to two decimal places. Never stores a float.
 */
export function parseBasePriceCents(value: unknown): number | null {
  if (value === undefined || value === null) return null;
  const raw = String(value).trim();
  if (raw === '') return null;
  if (!/^\d+(\.\d{1,2})?$/.test(raw)) {
    throw new OfferInputError('Base price must be a dollar amount like 12 or 12.99.');
  }
  const [dollarsPart, centsPart = ''] = raw.split('.');
  const dollars = Number(dollarsPart);
  const cents = centsPart === '' ? 0 : Number(centsPart.padEnd(2, '0'));
  if (!Number.isInteger(dollars) || dollars < 0 || !Number.isInteger(cents) || cents < 0 || cents > 99) {
    throw new OfferInputError('Base price must be a dollar amount like 12 or 12.99.');
  }
  const total = dollars * 100 + cents;
  if (total > 99_999_999) {
    throw new OfferInputError('Base price is too large.');
  }
  return total;
}

/** Optional compliance marker. Blank means unused (typical for digital). */
export function parseComplianceStatus(value: unknown): OfferComplianceStatus | null {
  if (value === undefined || value === null) return null;
  const raw = String(value).trim();
  if (raw === '') return null;
  if (!(OFFER_COMPLIANCE_STATUSES as readonly string[]).includes(raw)) {
    throw new OfferInputError('Choose a compliance status, or leave it blank.');
  }
  return raw as OfferComplianceStatus;
}

/** Parse the create/edit form. Missing name is a clear message, not a blank row. */
export function parseOfferInput(input: Record<string, unknown>): OfferInput {
  const name = nameSchema.safeParse(input.name ?? '');
  if (!name.success) {
    throw new OfferInputError(name.error.issues[0]?.message ?? 'Name is required.');
  }
  const description = descriptionSchema.safeParse(input.description ?? '');
  if (!description.success) {
    throw new OfferInputError(description.error.issues[0]?.message ?? 'Description is too long.');
  }
  const format = formatSchema.safeParse(input.format ?? 'digital');
  if (!format.success) {
    throw new OfferInputError(format.error.issues[0]?.message ?? 'Choose digital or physical.');
  }
  const license = licenseSchema.safeParse(input.license ?? 'personal');
  if (!license.success) {
    throw new OfferInputError(license.error.issues[0]?.message ?? 'Choose personal or commercial.');
  }
  const currencyRaw = typeof input.currency === 'string' ? input.currency.trim().toLowerCase() : 'usd';
  const currency = currencyRaw === '' ? 'usd' : currencyRaw;
  if (!/^[a-z]{3}$/.test(currency)) {
    throw new OfferInputError('Currency must be a three-letter code like usd.');
  }
  return {
    name: name.data,
    description: description.data,
    format: format.data,
    license: license.data,
    sizeSet: parseOfferSizeSet(input.sizeSet),
    complianceStatus: parseComplianceStatus(input.complianceStatus),
    basePriceCents: parseBasePriceCents(input.basePrice),
    currency
  };
}

/** A required offer id from a form field. */
export function parseOfferId(value: unknown): string {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new OfferInputError('Choose an offer.');
  }
  return value.trim();
}

/** A required roll id from a form field. */
export function parseOfferRollId(value: unknown): string {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new OfferInputError('Choose an artwork.');
  }
  return value.trim();
}

/** Textarea/input default for a hand-entered size set. */
export function offerSizeSetText(items: string[]): string {
  return items.join(', ');
}

/** Short count label used on cards and detail headers. */
export function offerArtworkCount(count: number): string {
  return `${count} ${count === 1 ? 'artwork' : 'artworks'}`;
}

/** Format stored cents for the price input (dollars, two decimals when needed). */
export function formatOfferPriceInput(cents: number | null): string {
  if (cents === null) return '';
  const dollars = Math.trunc(cents / 100);
  const remainder = Math.abs(cents % 100);
  if (remainder === 0) return String(dollars);
  return `${dollars}.${String(remainder).padStart(2, '0')}`;
}

/** Display a stored price. Blank means no price set. */
export function formatOfferPrice(cents: number | null, currency = 'usd'): string {
  if (cents === null) return 'No price set';
  const amount = formatOfferPriceInput(cents);
  return currency.toLowerCase() === 'usd' ? `$${amount}` : `${amount} ${currency.toUpperCase()}`;
}

export function offerComplianceLabel(status: OfferComplianceStatus | null): string {
  if (!status) return 'None';
  return OFFER_COMPLIANCE_LABELS[status];
}
