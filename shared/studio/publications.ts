import { z } from 'zod';
import type { CampaignIncomingLink } from './campaigns.js';
import type { DashboardMetrics } from './dashboard-metrics.js';

/**
 * Studio publications (PAT-185), shown in the app as the Posting log (PAT-483): one offer or roll on
 * one channel. All figures are typed by hand, and saving an entry never posts anything.
 */
export const PUBLICATIONS_PATH = '/posting-log';

export const PUBLICATION_CHANNEL_MAX = 80;
export const PUBLICATION_URL_MAX = 2000;
export const PUBLICATION_NOTES_MAX = 4000;
export const PUBLICATION_REFERRAL_TAG_MAX = 200;

export const PUBLICATION_TYPES = ['sale', 'promo'] as const;
export type PublicationType = (typeof PUBLICATION_TYPES)[number];

export const PUBLICATION_STATUSES = ['draft', 'live', 'paused', 'removed'] as const;
export type PublicationStatus = (typeof PUBLICATION_STATUSES)[number];

export const PUBLICATION_STATUS_LABELS: Record<PublicationStatus, string> = {
  draft: 'Draft',
  live: 'Live',
  paused: 'Paused',
  removed: 'Removed'
};

/** The published item is exactly one of an offer or an artwork (roll). */
export const PUBLICATION_SUBJECTS = ['offer', 'artwork'] as const;
export type PublicationSubject = (typeof PUBLICATION_SUBJECTS)[number];

/**
 * Fee examples shown next to the fees/net fields. Manual entry only — do not
 * invent a live payment API or auto-calculate from a storefront.
 */
export const PUBLICATION_FEE_HELP =
  'Examples: Gumroad 10% + $0.50 direct, or 30% via Discover; Etsy $0.20 listing + 6.5% transaction. Type fees and net yourself.';

export function publicationPath(publicationId: string): string {
  return `${PUBLICATIONS_PATH}/${encodeURIComponent(publicationId)}`;
}

/** A publication as the index lists it. */
export interface PublicationSummary {
  id: string;
  type: PublicationType;
  channel: string;
  url: string | null;
  status: PublicationStatus;
  publishedAt: string | null;
  priceCents: number | null;
  feesCents: number | null;
  netCents: number | null;
  visits: number;
  favorites: number;
  orders: number;
  clicks: number;
  referralTag: string | null;
  renewsAt: string | null;
  notes: string | null;
  rollId: string | null;
  offerId: string | null;
  targetOfferId: string | null;
  /** Display label for the published item (offer name or recipe · seed). */
  subjectLabel: string;
  /** Display label for a promo's target offer, when set. */
  targetOfferLabel: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PublicationDetail extends PublicationSummary {
  /** Creative variants that link this publication (PAT-228). */
  campaigns: CampaignIncomingLink[];
}

/** Hand-entered fields on the create/edit form. */
export interface PublicationInput {
  type: PublicationType;
  channel: string;
  url: string | null;
  status: PublicationStatus;
  publishedAt: string | null;
  priceCents: number | null;
  feesCents: number | null;
  netCents: number | null;
  visits: number;
  favorites: number;
  orders: number;
  clicks: number;
  referralTag: string | null;
  renewsAt: string | null;
  notes: string | null;
  rollId: string | null;
  offerId: string | null;
  targetOfferId: string | null;
}

export class PublicationInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PublicationInputError';
  }
}

/** What a publication form action returns. */
export interface PublicationActionResult {
  ok: boolean;
  message: string;
}

/** Server entry points the publication routes call. Validation happens server-side. */
export interface PublicationsApi {
  list(): PublicationSummary[];
  find(publicationId: string): PublicationDetail | null;
  create(form: Record<string, unknown>): PublicationDetail;
  update(publicationId: string, form: Record<string, unknown>): PublicationDetail;
  delete(publicationId: string): void;
  /** Hand-entered publication rollups for `/dashboard` (PAT-186). */
  dashboardMetrics(): DashboardMetrics;
}

const channelSchema = z
  .string()
  .trim()
  .min(1, 'Channel is required.')
  .max(PUBLICATION_CHANNEL_MAX, `Channel must be ${PUBLICATION_CHANNEL_MAX} characters or fewer.`);

const typeSchema = z.enum(PUBLICATION_TYPES);
const statusSchema = z.enum(PUBLICATION_STATUSES);

/**
 * Parse a dollar amount into integer cents. Blank is null.
 * Accepts whole dollars or up to two decimal places. Never stores a float.
 */
export function parsePublicationCents(value: unknown, label: string): number | null {
  if (value === undefined || value === null) return null;
  const raw = String(value).trim();
  if (raw === '') return null;
  if (!/^\d+(\.\d{1,2})?$/.test(raw)) {
    throw new PublicationInputError(`${label} must be a dollar amount like 12 or 12.99.`);
  }
  const [dollarsPart, centsPart = ''] = raw.split('.');
  const dollars = Number(dollarsPart);
  const cents = centsPart === '' ? 0 : Number(centsPart.padEnd(2, '0'));
  if (!Number.isInteger(dollars) || dollars < 0 || !Number.isInteger(cents) || cents < 0 || cents > 99) {
    throw new PublicationInputError(`${label} must be a dollar amount like 12 or 12.99.`);
  }
  const total = dollars * 100 + cents;
  if (total > 99_999_999) {
    throw new PublicationInputError(`${label} is too large.`);
  }
  return total;
}

/** Non-negative whole number metric. Blank defaults to 0. */
export function parsePublicationMetric(value: unknown, label: string): number {
  if (value === undefined || value === null) return 0;
  const raw = String(value).trim();
  if (raw === '') return 0;
  if (!/^\d+$/.test(raw)) {
    throw new PublicationInputError(`${label} must be a whole number.`);
  }
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 0 || n > 99_999_999) {
    throw new PublicationInputError(`${label} must be a whole number.`);
  }
  return n;
}

/** Optional ISO date (YYYY-MM-DD) or full ISO timestamp. Blank is null. */
export function parsePublicationDate(value: unknown, label: string): string | null {
  if (value === undefined || value === null) return null;
  const raw = String(value).trim();
  if (raw === '') return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    const parsed = Date.parse(`${raw}T00:00:00.000Z`);
    if (Number.isNaN(parsed)) {
      throw new PublicationInputError(`${label} must be a valid date.`);
    }
    return raw;
  }
  // Accept only a full ISO-8601 timestamp (the form uses YYYY-MM-DD; stored values may be ISO).
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/.test(raw)) {
    throw new PublicationInputError(`${label} must be a date like 2026-03-15.`);
  }
  const parsed = Date.parse(raw);
  if (Number.isNaN(parsed)) {
    throw new PublicationInputError(`${label} must be a date like 2026-03-15.`);
  }
  return new Date(parsed).toISOString();
}

function parseOptionalText(value: unknown, max: number, label: string): string | null {
  if (value === undefined || value === null) return null;
  const raw = String(value).trim();
  if (raw === '') return null;
  if (raw.length > max) {
    throw new PublicationInputError(`${label} must be ${max} characters or fewer.`);
  }
  return raw;
}

function parseOptionalId(value: unknown): string | null {
  if (value === undefined || value === null) return null;
  const raw = String(value).trim();
  return raw === '' ? null : raw;
}

/**
 * Resolve the published item: exactly one of offer or artwork.
 * Form fields: `subject` (`offer`|`artwork`), `offerId`, `rollId`.
 */
export function parsePublicationSubject(input: Record<string, unknown>): {
  rollId: string | null;
  offerId: string | null;
} {
  const subjectRaw = typeof input.subject === 'string' ? input.subject.trim() : '';
  const offerId = parseOptionalId(input.offerId);
  const rollId = parseOptionalId(input.rollId);

  if (subjectRaw === 'offer' || (!subjectRaw && offerId && !rollId)) {
    if (!offerId) throw new PublicationInputError('Choose an offer for this entry.');
    return { rollId: null, offerId };
  }
  if (subjectRaw === 'artwork' || (!subjectRaw && rollId && !offerId)) {
    if (!rollId) throw new PublicationInputError('Choose an artwork for this entry.');
    return { rollId, offerId: null };
  }
  if (offerId && rollId) {
    throw new PublicationInputError('Choose either an offer or an artwork, not both.');
  }
  if (!offerId && !rollId) {
    throw new PublicationInputError('Choose an offer or an artwork for this entry.');
  }
  // Ambiguous subject with one id already handled; fall through for unknown subject labels.
  if (!(PUBLICATION_SUBJECTS as readonly string[]).includes(subjectRaw)) {
    throw new PublicationInputError('Choose whether this entry is for an offer or an artwork.');
  }
  throw new PublicationInputError('Choose an offer or an artwork for this entry.');
}

/** Parse the create/edit form. Missing channel or subject is a clear message. */
export function parsePublicationInput(input: Record<string, unknown>): PublicationInput {
  const channel = channelSchema.safeParse(input.channel ?? '');
  if (!channel.success) {
    throw new PublicationInputError(channel.error.issues[0]?.message ?? 'Channel is required.');
  }
  const type = typeSchema.safeParse(input.type ?? 'sale');
  if (!type.success) {
    throw new PublicationInputError('Type must be sale or promo.');
  }
  const status = statusSchema.safeParse(input.status ?? 'draft');
  if (!status.success) {
    throw new PublicationInputError('Choose a status: draft, live, paused, or removed.');
  }

  const { rollId, offerId } = parsePublicationSubject(input);
  const targetOfferId = parseOptionalId(input.targetOfferId);
  if (type.data === 'promo' && !targetOfferId) {
    throw new PublicationInputError('A promo needs a target offer.');
  }

  return {
    type: type.data,
    channel: channel.data,
    url: parseOptionalText(input.url, PUBLICATION_URL_MAX, 'URL'),
    status: status.data,
    publishedAt: parsePublicationDate(input.publishedAt, 'Posted date'),
    priceCents: parsePublicationCents(input.price, 'Price'),
    feesCents: parsePublicationCents(input.fees, 'Fees'),
    netCents: parsePublicationCents(input.net, 'Net'),
    visits: parsePublicationMetric(input.visits, 'Visits'),
    favorites: parsePublicationMetric(input.favorites, 'Favorites'),
    orders: parsePublicationMetric(input.orders, 'Orders'),
    clicks: parsePublicationMetric(input.clicks, 'Clicks'),
    referralTag: parseOptionalText(input.referralTag, PUBLICATION_REFERRAL_TAG_MAX, 'Referral tag'),
    renewsAt: parsePublicationDate(input.renewsAt, 'Renewal or expiry date'),
    notes: parseOptionalText(input.notes, PUBLICATION_NOTES_MAX, 'Notes'),
    rollId,
    offerId,
    targetOfferId: type.data === 'promo' ? targetOfferId : null
  };
}

/** A required publication id from a form field. */
export function parsePublicationId(value: unknown): string {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new PublicationInputError('Choose a posting log entry.');
  }
  return value.trim();
}

/** Format stored cents for money inputs (dollars, two decimals when needed). */
export function formatPublicationPriceInput(cents: number | null): string {
  if (cents === null) return '';
  const dollars = Math.trunc(cents / 100);
  const remainder = Math.abs(cents % 100);
  if (remainder === 0) return String(dollars);
  return `${dollars}.${String(remainder).padStart(2, '0')}`;
}

/** Display a stored money amount. Blank means not set. */
export function formatPublicationMoney(cents: number | null): string {
  if (cents === null) return '—';
  return `$${formatPublicationPriceInput(cents)}`;
}

/** Date input value (YYYY-MM-DD) from a stored ISO string. */
export function formatPublicationDateInput(value: string | null): string {
  if (!value) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const parsed = Date.parse(value);
  if (Number.isNaN(parsed)) return '';
  return new Date(parsed).toISOString().slice(0, 10);
}

export function publicationStatusLabel(status: PublicationStatus): string {
  return PUBLICATION_STATUS_LABELS[status];
}

/** Short card subtitle: channel · type · status. */
export function publicationCardMeta(
  publication: Pick<PublicationSummary, 'channel' | 'type' | 'status'>
): string {
  return `${publication.channel} · ${publication.type} · ${publicationStatusLabel(publication.status)}`;
}
