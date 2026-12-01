import { formatPublicationMoney, publicationPath } from './publications.js';

/** Studio dashboard (PAT-186). Every figure is a rollup of hand-entered publication fields. */
export const DASHBOARD_PATH = '/dashboard';

/** Days in the "last 30 days" net-revenue window. */
export const DASHBOARD_REVENUE_WINDOW_DAYS = 30;

/** One publication row as the rollup sees it. */
export interface DashboardPublicationInput {
  id: string;
  channel: string;
  type: 'sale' | 'promo';
  status: 'draft' | 'live' | 'paused' | 'removed';
  publishedAt: string | null;
  netCents: number | null;
  visits: number;
  orders: number;
  referralTag: string | null;
  rollId: string | null;
  offerId: string | null;
  targetOfferId: string | null;
  subjectLabel: string;
}

/** Offer id → display name for by-offer rows. */
export type DashboardOfferNames = Record<string, string>;

/**
 * Collection membership for attributing publications.
 * `rollIds` is the set of artwork ids in the collection.
 */
export interface DashboardCollectionInput {
  id: string;
  name: string;
  rollIds: string[];
}

/** Offer id → roll ids packed in that offer (for collection attribution). */
export type DashboardOfferRolls = Record<string, string[]>;

export interface DashboardMetricsInput {
  publications: DashboardPublicationInput[];
  offerNames: DashboardOfferNames;
  offerRolls: DashboardOfferRolls;
  collections: DashboardCollectionInput[];
  /** Injectable clock for the 30-day window. Defaults to `Date.now()`. */
  nowMs?: number;
}

/** Conversion or per-visit rate. `null` means visits are 0 — show an empty state, not 0%. */
export type DashboardRate = number | null;

export interface DashboardPublicationConversion {
  publicationId: string;
  href: string;
  label: string;
  channel: string;
  orders: number;
  visits: number;
  conversion: DashboardRate;
}

export interface DashboardOfferBreakdown {
  offerId: string;
  name: string;
  netCents: number | null;
  orders: number;
  visits: number;
  ordersPerVisit: DashboardRate;
}

export interface DashboardCollectionBreakdown {
  collectionId: string;
  name: string;
  netCents: number | null;
  orders: number;
  visits: number;
  conversion: DashboardRate;
}

export interface DashboardReferralBreakdown {
  tag: string;
  orders: number;
  publicationCount: number;
}

export interface DashboardMetrics {
  netRevenueLast30DaysCents: number | null;
  netRevenueAllTimeCents: number | null;
  paidOrders: number;
  livePublicationCount: number;
  publicationConversions: DashboardPublicationConversion[];
  byOffer: DashboardOfferBreakdown[];
  byCollection: DashboardCollectionBreakdown[];
  byReferral: DashboardReferralBreakdown[];
  /** True when there are no publications at all. */
  empty: boolean;
}

function parsePublishedAtMs(publishedAt: string | null): number | null {
  if (!publishedAt) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(publishedAt)) {
    const ms = Date.parse(`${publishedAt}T00:00:00.000Z`);
    return Number.isNaN(ms) ? null : ms;
  }
  const ms = Date.parse(publishedAt);
  return Number.isNaN(ms) ? null : ms;
}

function sumNetCents(values: Array<number | null>): number | null {
  let sum = 0;
  let saw = false;
  for (const value of values) {
    if (value === null) continue;
    sum += value;
    saw = true;
  }
  return saw ? sum : null;
}

function rate(orders: number, visits: number): DashboardRate {
  if (visits <= 0) return null;
  return orders / visits;
}

/** Offer a publication attributes to for the by-offer rollup. */
export function publicationOfferId(publication: DashboardPublicationInput): string | null {
  if (publication.offerId) return publication.offerId;
  if (publication.type === 'promo' && publication.targetOfferId) return publication.targetOfferId;
  return null;
}

/** Roll ids a publication touches for collection attribution. */
export function publicationRollIds(
  publication: DashboardPublicationInput,
  offerRolls: DashboardOfferRolls
): string[] {
  if (publication.rollId) return [publication.rollId];
  const offerId = publicationOfferId(publication);
  if (!offerId) return [];
  return offerRolls[offerId] ?? [];
}

/**
 * Pure rollup over hand-entered publication fields.
 * Never invents numbers: missing net is omitted from money sums; visits 0 → null rates.
 */
export function computeDashboardMetrics(input: DashboardMetricsInput): DashboardMetrics {
  const publications = input.publications;
  if (publications.length === 0) {
    return {
      netRevenueLast30DaysCents: null,
      netRevenueAllTimeCents: null,
      paidOrders: 0,
      livePublicationCount: 0,
      publicationConversions: [],
      byOffer: [],
      byCollection: [],
      byReferral: [],
      empty: true
    };
  }

  const nowMs = input.nowMs ?? Date.now();
  const windowStartMs = nowMs - DASHBOARD_REVENUE_WINDOW_DAYS * 24 * 60 * 60 * 1000;

  const netAllTime = sumNetCents(publications.map((publication) => publication.netCents));
  const netLast30 = sumNetCents(
    publications.map((publication) => {
      const publishedMs = parsePublishedAtMs(publication.publishedAt);
      if (publishedMs === null || publishedMs < windowStartMs || publishedMs > nowMs) return null;
      return publication.netCents;
    })
  );

  const paidOrders = publications.reduce((sum, publication) => sum + publication.orders, 0);
  const livePublicationCount = publications.filter((publication) => publication.status === 'live').length;

  const publicationConversions: DashboardPublicationConversion[] = publications
    .map((publication) => ({
      publicationId: publication.id,
      href: publicationPath(publication.id),
      label: publication.subjectLabel,
      channel: publication.channel,
      orders: publication.orders,
      visits: publication.visits,
      conversion: rate(publication.orders, publication.visits)
    }))
    .sort((a, b) => a.channel.localeCompare(b.channel) || a.publicationId.localeCompare(b.publicationId));

  const offerBuckets = new Map<string, { netValues: Array<number | null>; orders: number; visits: number }>();
  for (const publication of publications) {
    const offerId = publicationOfferId(publication);
    if (!offerId) continue;
    const bucket = offerBuckets.get(offerId) ?? { netValues: [], orders: 0, visits: 0 };
    bucket.netValues.push(publication.netCents);
    bucket.orders += publication.orders;
    bucket.visits += publication.visits;
    offerBuckets.set(offerId, bucket);
  }
  const byOffer: DashboardOfferBreakdown[] = [...offerBuckets.entries()]
    .map(([offerId, bucket]) => ({
      offerId,
      name: input.offerNames[offerId] ?? 'Unknown offer',
      netCents: sumNetCents(bucket.netValues),
      orders: bucket.orders,
      visits: bucket.visits,
      ordersPerVisit: rate(bucket.orders, bucket.visits)
    }))
    .sort((a, b) => a.name.localeCompare(b.name) || a.offerId.localeCompare(b.offerId));

  const collectionBuckets = new Map<
    string,
    { name: string; netValues: Array<number | null>; orders: number; visits: number }
  >();
  for (const collection of input.collections) {
    const rollSet = new Set(collection.rollIds);
    if (rollSet.size === 0) {
      collectionBuckets.set(collection.id, {
        name: collection.name,
        netValues: [],
        orders: 0,
        visits: 0
      });
      continue;
    }
    const bucket = { name: collection.name, netValues: [] as Array<number | null>, orders: 0, visits: 0 };
    for (const publication of publications) {
      const rolls = publicationRollIds(publication, input.offerRolls);
      if (!rolls.some((rollId) => rollSet.has(rollId))) continue;
      bucket.netValues.push(publication.netCents);
      bucket.orders += publication.orders;
      bucket.visits += publication.visits;
    }
    collectionBuckets.set(collection.id, bucket);
  }
  const byCollection: DashboardCollectionBreakdown[] = [...collectionBuckets.entries()]
    .map(([collectionId, bucket]) => ({
      collectionId,
      name: bucket.name,
      netCents: sumNetCents(bucket.netValues),
      orders: bucket.orders,
      visits: bucket.visits,
      conversion: rate(bucket.orders, bucket.visits)
    }))
    .sort((a, b) => a.name.localeCompare(b.name) || a.collectionId.localeCompare(b.collectionId));

  const referralBuckets = new Map<string, { orders: number; publicationCount: number }>();
  for (const publication of publications) {
    const tag = publication.referralTag?.trim();
    if (!tag) continue;
    const bucket = referralBuckets.get(tag) ?? { orders: 0, publicationCount: 0 };
    bucket.orders += publication.orders;
    bucket.publicationCount += 1;
    referralBuckets.set(tag, bucket);
  }
  const byReferral: DashboardReferralBreakdown[] = [...referralBuckets.entries()]
    .map(([tag, bucket]) => ({
      tag,
      orders: bucket.orders,
      publicationCount: bucket.publicationCount
    }))
    .sort((a, b) => a.tag.localeCompare(b.tag));

  return {
    netRevenueLast30DaysCents: netLast30,
    netRevenueAllTimeCents: netAllTime,
    paidOrders,
    livePublicationCount,
    publicationConversions,
    byOffer,
    byCollection,
    byReferral,
    empty: false
  };
}

/** Display a rate as a percent, or an empty marker when visits are 0. */
export function formatDashboardRate(value: DashboardRate, emptyLabel = 'No visits yet'): string {
  if (value === null) return emptyLabel;
  const percent = value * 100;
  if (Number.isInteger(percent)) return `${percent}%`;
  return `${percent.toFixed(1)}%`;
}

/** Display orders-per-visit, or an empty marker when visits are 0. */
export function formatDashboardPerVisit(value: DashboardRate, emptyLabel = 'No visits yet'): string {
  if (value === null) return emptyLabel;
  if (Number.isInteger(value)) return String(value);
  // Keep enough precision that 1/40 stays "0.025" instead of rounding to "0.03".
  return value.toFixed(3).replace(/\.?0+$/, '');
}

/** Money for dashboard totals. Null means no net was entered on any included publication. */
export function formatDashboardMoney(cents: number | null): string {
  if (cents === null) return '—';
  return formatPublicationMoney(cents);
}
