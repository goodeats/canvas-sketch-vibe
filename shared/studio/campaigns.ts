import { z } from 'zod';
import type { OfferArtwork } from './offers.js';

/** Studio campaigns (PAT-228): one offer, several creative angles, hand-entered metrics. */
export const CAMPAIGNS_PATH = '/campaigns';

export const CAMPAIGN_NAME_MAX = 80;
export const CAMPAIGN_HYPOTHESIS_MAX = 2000;
export const CAMPAIGN_METRIC_LABEL_MAX = 40;
export const CAMPAIGN_NOTES_MAX = 4000;
export const CAMPAIGN_ANGLE_MAX = 80;
export const CAMPAIGN_CHANNEL_MAX = 80;
export const CAMPAIGN_TEXT_MAX = 2000;
export const CAMPAIGN_CTA_MAX = 80;
export const CAMPAIGN_LANDING_SLUG_MAX = 80;
export const CAMPAIGN_STOREFRONT_URL_MAX = 2000;

export const CAMPAIGN_STATUSES = ['draft', 'active', 'completed'] as const;
export type CampaignStatus = (typeof CAMPAIGN_STATUSES)[number];

export const CAMPAIGN_STATUS_LABELS: Record<CampaignStatus, string> = {
  draft: 'Draft',
  active: 'Active',
  completed: 'Completed'
};

export const CAMPAIGN_VARIANT_RESULTS = ['pending', 'pass', 'fail'] as const;
export type CampaignVariantResult = (typeof CAMPAIGN_VARIANT_RESULTS)[number];

export const CAMPAIGN_VARIANT_RESULT_LABELS: Record<CampaignVariantResult, string> = {
  pending: 'Pending',
  pass: 'Pass',
  fail: 'Fail'
};

export function campaignPath(campaignId: string): string {
  return `${CAMPAIGNS_PATH}/${encodeURIComponent(campaignId)}`;
}

/** Linked publication shown on a variant for reference numbers only. */
export interface CampaignVariantPublication {
  id: string;
  type: 'sale' | 'promo';
  channel: string;
  status: 'draft' | 'live' | 'paused' | 'removed';
  visits: number;
  orders: number;
  clicks: number;
}

export interface CampaignVariant {
  id: string;
  campaignId: string;
  angleName: string;
  channel: string | null;
  positioning: string | null;
  headline: string | null;
  body: string | null;
  ctaLabel: string | null;
  cropMockupNotes: string | null;
  featuredRollId: string | null;
  featuredRollLabel: string | null;
  artworkVariantId: string | null;
  startDate: string | null;
  endDate: string | null;
  metricValue: number | null;
  result: CampaignVariantResult;
  landingSlug: string | null;
  landingPublished: boolean;
  storefrontUrl: string | null;
  publications: CampaignVariantPublication[];
  createdAt: string;
  updatedAt: string;
}

/** A campaign as the index lists it. */
export interface CampaignSummary {
  id: string;
  name: string;
  hypothesis: string;
  offerId: string;
  offerName: string;
  metricLabel: string;
  startDate: string | null;
  endDate: string | null;
  status: CampaignStatus;
  winnerVariantId: string | null;
  notes: string | null;
  variantCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface CampaignDetail extends CampaignSummary {
  variants: CampaignVariant[];
  offerArtworks: OfferArtwork[];
}

/** Incoming campaign/variant link on offer, artwork, or publication detail. */
export interface CampaignIncomingLink {
  campaignId: string;
  campaignName: string;
  campaignStatus: CampaignStatus;
  variantId: string;
  angleName: string;
  channel: string | null;
  result: CampaignVariantResult;
  metricLabel: string;
  metricValue: number | null;
}

export interface CampaignInput {
  name: string;
  hypothesis: string;
  offerId: string;
  metricLabel: string;
  startDate: string | null;
  endDate: string | null;
  status: CampaignStatus;
  notes: string | null;
}

export interface CampaignVariantInput {
  angleName: string;
  channel: string | null;
  positioning: string | null;
  headline: string | null;
  body: string | null;
  ctaLabel: string | null;
  cropMockupNotes: string | null;
  featuredRollId: string | null;
  artworkVariantId: string | null;
  startDate: string | null;
  endDate: string | null;
  metricValue: number | null;
  result: CampaignVariantResult;
  landingSlug: string | null;
  landingPublished: boolean;
  storefrontUrl: string | null;
}

export class CampaignInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CampaignInputError';
  }
}

export interface CampaignActionResult {
  ok: boolean;
  message: string;
}

export interface CampaignsApi {
  list(): CampaignSummary[];
  find(campaignId: string): CampaignDetail | null;
  create(form: Record<string, unknown>): CampaignDetail;
  update(campaignId: string, form: Record<string, unknown>): CampaignDetail;
  delete(campaignId: string): void;
  createVariant(campaignId: string, form: Record<string, unknown>): CampaignDetail;
  updateVariant(campaignId: string, variantId: string, form: Record<string, unknown>): CampaignDetail;
  deleteVariant(campaignId: string, variantId: string): CampaignDetail;
  linkPublication(campaignId: string, variantId: string, publicationId: string): CampaignDetail;
  unlinkPublication(campaignId: string, variantId: string, publicationId: string): CampaignDetail;
  setWinner(campaignId: string, variantId: string | null): CampaignDetail;
}

const nameSchema = z
  .string()
  .trim()
  .min(1, 'Name is required.')
  .max(CAMPAIGN_NAME_MAX, `Name must be ${CAMPAIGN_NAME_MAX} characters or fewer.`);

const hypothesisSchema = z
  .string()
  .trim()
  .min(1, 'Hypothesis is required.')
  .max(CAMPAIGN_HYPOTHESIS_MAX, `Hypothesis must be ${CAMPAIGN_HYPOTHESIS_MAX} characters or fewer.`);

const metricLabelSchema = z
  .string()
  .trim()
  .min(1, 'Metric label is required.')
  .max(CAMPAIGN_METRIC_LABEL_MAX, `Metric label must be ${CAMPAIGN_METRIC_LABEL_MAX} characters or fewer.`);

const notesSchema = z
  .string()
  .trim()
  .max(CAMPAIGN_NOTES_MAX, `Notes must be ${CAMPAIGN_NOTES_MAX} characters or fewer`)
  .optional();

const angleSchema = z
  .string()
  .trim()
  .min(1, 'Angle name is required.')
  .max(CAMPAIGN_ANGLE_MAX, `Angle name must be ${CAMPAIGN_ANGLE_MAX} characters or fewer.`);

const optionalText = (max: number, label: string) =>
  z.string().trim().max(max, `${label} must be ${max} characters or fewer.`).optional();

/** ISO date (YYYY-MM-DD) or blank → null. */
export function parseOptionalDate(value: unknown, label: string): string | null {
  if (value === undefined || value === null) return null;
  const raw = String(value).trim();
  if (raw === '') return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    throw new CampaignInputError(`${label} must be a date like 2026-01-15.`);
  }
  const time = Date.parse(`${raw}T00:00:00.000Z`);
  if (!Number.isFinite(time)) {
    throw new CampaignInputError(`${label} must be a valid date.`);
  }
  return raw;
}

/** Blank → null. Accepts integers or decimals. */
export function parseOptionalMetricValue(value: unknown): number | null {
  if (value === undefined || value === null) return null;
  const raw = String(value).trim();
  if (raw === '') return null;
  if (!/^-?\d+(\.\d+)?$/.test(raw)) {
    throw new CampaignInputError('Metric value must be a number.');
  }
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) {
    throw new CampaignInputError('Metric value must be a number.');
  }
  return parsed;
}

/**
 * Normalize a human-readable landing slug: trim, lowercase, spaces → hyphens,
 * keep [a-z0-9-]. Blank becomes null. Used so PAT-231 can read a stable slug.
 */
export function normalizeLandingSlug(value: unknown): string | null {
  if (value === undefined || value === null) return null;
  const raw = String(value).trim().toLowerCase();
  if (raw === '') return null;
  const slug = raw
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  if (slug === '') {
    throw new CampaignInputError('Landing slug needs at least one letter or number.');
  }
  if (slug.length > CAMPAIGN_LANDING_SLUG_MAX) {
    throw new CampaignInputError(`Landing slug must be ${CAMPAIGN_LANDING_SLUG_MAX} characters or fewer.`);
  }
  return slug;
}

function optionalId(value: unknown): string | null {
  if (value === undefined || value === null) return null;
  const raw = String(value).trim();
  return raw === '' ? null : raw;
}

function optionalNullableText(value: unknown, max: number, label: string): string | null {
  if (value === undefined || value === null) return null;
  const parsed = optionalText(max, label).safeParse(String(value));
  if (!parsed.success) {
    throw new CampaignInputError(parsed.error.issues[0]?.message ?? `${label} is invalid.`);
  }
  const text = parsed.data ?? '';
  return text === '' ? null : text;
}

/** Parse the create/edit campaign form. */
export function parseCampaignInput(input: Record<string, unknown>): CampaignInput {
  const name = nameSchema.safeParse(input.name ?? '');
  if (!name.success) {
    throw new CampaignInputError(name.error.issues[0]?.message ?? 'Name is required.');
  }
  const hypothesis = hypothesisSchema.safeParse(input.hypothesis ?? '');
  if (!hypothesis.success) {
    throw new CampaignInputError(hypothesis.error.issues[0]?.message ?? 'Hypothesis is required.');
  }
  const offerId = optionalId(input.offerId);
  if (!offerId) throw new CampaignInputError('Choose an offer.');
  const metricLabel = metricLabelSchema.safeParse(input.metricLabel ?? '');
  if (!metricLabel.success) {
    throw new CampaignInputError(metricLabel.error.issues[0]?.message ?? 'Metric label is required.');
  }
  const status = z.enum(CAMPAIGN_STATUSES).safeParse(input.status ?? 'draft');
  if (!status.success) {
    throw new CampaignInputError('Choose draft, active, or completed.');
  }
  const notesRaw = notesSchema.safeParse(input.notes ?? '');
  if (!notesRaw.success) {
    throw new CampaignInputError(notesRaw.error.issues[0]?.message ?? 'Notes are too long.');
  }
  const notes = notesRaw.data && notesRaw.data.length > 0 ? notesRaw.data : null;
  return {
    name: name.data,
    hypothesis: hypothesis.data,
    offerId,
    metricLabel: metricLabel.data,
    startDate: parseOptionalDate(input.startDate, 'Start date'),
    endDate: parseOptionalDate(input.endDate, 'End date'),
    status: status.data,
    notes
  };
}

/** Parse a creative-variant form. */
export function parseCampaignVariantInput(input: Record<string, unknown>): CampaignVariantInput {
  const angleName = angleSchema.safeParse(input.angleName ?? '');
  if (!angleName.success) {
    throw new CampaignInputError(angleName.error.issues[0]?.message ?? 'Angle name is required.');
  }
  const result = z.enum(CAMPAIGN_VARIANT_RESULTS).safeParse(input.result ?? 'pending');
  if (!result.success) {
    throw new CampaignInputError('Choose pending, pass, or fail.');
  }
  const landingPublishedRaw = input.landingPublished;
  const landingPublished =
    landingPublishedRaw === true ||
    landingPublishedRaw === 'true' ||
    landingPublishedRaw === '1' ||
    landingPublishedRaw === 'on';
  return {
    angleName: angleName.data,
    channel: optionalNullableText(input.channel, CAMPAIGN_CHANNEL_MAX, 'Channel'),
    positioning: optionalNullableText(input.positioning, CAMPAIGN_TEXT_MAX, 'Positioning'),
    headline: optionalNullableText(input.headline, CAMPAIGN_TEXT_MAX, 'Headline'),
    body: optionalNullableText(input.body, CAMPAIGN_TEXT_MAX, 'Body'),
    ctaLabel: optionalNullableText(input.ctaLabel, CAMPAIGN_CTA_MAX, 'CTA label'),
    cropMockupNotes: optionalNullableText(input.cropMockupNotes, CAMPAIGN_TEXT_MAX, 'Crop / mockup notes'),
    featuredRollId: optionalId(input.featuredRollId),
    artworkVariantId: optionalId(input.artworkVariantId),
    startDate: parseOptionalDate(input.startDate, 'Start date'),
    endDate: parseOptionalDate(input.endDate, 'End date'),
    metricValue: parseOptionalMetricValue(input.metricValue),
    result: result.data,
    landingSlug: normalizeLandingSlug(input.landingSlug),
    landingPublished,
    storefrontUrl: optionalNullableText(input.storefrontUrl, CAMPAIGN_STOREFRONT_URL_MAX, 'Storefront URL')
  };
}

export function parseCampaignId(value: unknown): string {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new CampaignInputError('Choose a campaign.');
  }
  return value.trim();
}

export function parseVariantId(value: unknown): string {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new CampaignInputError('Choose a variant.');
  }
  return value.trim();
}

export function parsePublicationLinkId(value: unknown): string {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new CampaignInputError('Choose a publication.');
  }
  return value.trim();
}

/** Winner picker: blank clears the declared winner. */
export function parseWinnerVariantId(value: unknown): string | null {
  return optionalId(value);
}

export function campaignVariantCount(count: number): string {
  return `${count} ${count === 1 ? 'variant' : 'variants'}`;
}

export function formatMetricValue(value: number | null): string {
  if (value === null) return '—';
  return Number.isInteger(value) ? String(value) : String(value);
}
