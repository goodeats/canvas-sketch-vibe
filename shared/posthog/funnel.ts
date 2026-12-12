import type { DeployEnvironment } from './environment.js';

/** Studio funnel custom events (PAT-230). `$pageview` stays PostHog autocapture. */
export const STOREFRONT_CLICK_OUT_EVENT = 'storefront_click_out';
export const ORDER_LOGGED_EVENT = 'order_logged';

/**
 * Super-property keys registered from campaign-style query params so autocaptured
 * `$pageview` events break down cleanly. Cleared when absent on the next navigation.
 */
export const PAGEVIEW_ATTRIBUTION_KEYS = [
  'publication_id',
  'offer_id',
  'referral_tag',
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_content'
] as const;

export type PageviewAttributionKey = (typeof PAGEVIEW_ATTRIBUTION_KEYS)[number];

export type StudioFunnelPublication = {
  id: string;
  type: 'sale' | 'promo';
  channel: string;
  offerId: string | null;
  targetOfferId: string | null;
  rollId: string | null;
  referralTag: string | null;
};

export type StudioFunnelPropertyValue = string | number | boolean;

/** Drop null/undefined/empty-string keys. Never attach PII or full destination URLs here. */
export function omitNullishProperties(
  props: Record<string, StudioFunnelPropertyValue | null | undefined>
): Record<string, StudioFunnelPropertyValue> {
  const out: Record<string, StudioFunnelPropertyValue> = {};
  for (const [key, value] of Object.entries(props)) {
    if (value === null || value === undefined) continue;
    if (typeof value === 'string' && value.trim() === '') continue;
    out[key] = typeof value === 'string' ? value.trim() : value;
  }
  return out;
}

/**
 * Shared properties on every Studio funnel custom event.
 * `offer_id` is `offer_id` for sales and `target_offer_id` for promos.
 * `artwork_id` is the roll when the subject is an artwork.
 */
export function studioFunnelSharedProperties(
  publication: StudioFunnelPublication,
  environment: DeployEnvironment,
  options?: { referralTagOverride?: string | null }
): Record<string, StudioFunnelPropertyValue> {
  const offerId = publication.type === 'promo' ? publication.targetOfferId : publication.offerId;
  const referralTag = options?.referralTagOverride ?? publication.referralTag;
  return omitNullishProperties({
    environment,
    publication_id: publication.id,
    offer_id: offerId,
    artwork_id: publication.rollId,
    channel: publication.channel,
    referral_tag: referralTag,
    publication_type: publication.type
  });
}

function readParam(
  params: URLSearchParams | Record<string, string | null | undefined>,
  key: string
): string | undefined {
  if (params instanceof URLSearchParams) {
    const value = params.get(key);
    return value?.trim() || undefined;
  }
  const value = params[key];
  return typeof value === 'string' ? value.trim() || undefined : undefined;
}

/**
 * Map inbound query params onto funnel property names for `$pageview` registration.
 * `publication` → `publication_id`, `offer` → `offer_id`, `ref` / `utm_campaign` → `referral_tag`.
 */
export function pageviewAttributionFromSearchParams(
  params: URLSearchParams | Record<string, string | null | undefined>
): Record<string, string> {
  const utmCampaign = readParam(params, 'utm_campaign');
  const ref = readParam(params, 'ref');
  return omitNullishProperties({
    publication_id: readParam(params, 'publication'),
    offer_id: readParam(params, 'offer'),
    referral_tag: ref || utmCampaign,
    utm_source: readParam(params, 'utm_source'),
    utm_medium: readParam(params, 'utm_medium'),
    utm_campaign: utmCampaign,
    utm_content: readParam(params, 'utm_content')
  }) as Record<string, string>;
}

/** Optional URL-only UTM keys to attach on a click-out (not persisted on the publication). */
export function utmPropertiesFromAttribution(attribution: Record<string, string>): Record<string, string> {
  return omitNullishProperties({
    utm_source: attribution.utm_source,
    utm_medium: attribution.utm_medium,
    utm_campaign: attribution.utm_campaign,
    utm_content: attribution.utm_content
  }) as Record<string, string>;
}

/** Stable distinct_id for order_logged (never the signed-in owner's user id). */
export function publicationDistinctId(publicationId: string): string {
  return `publication:${publicationId}`;
}

/** Hostname only; rejects non-http(s) schemes so redirects cannot open arbitrary URLs. */
export function httpDestinationHost(url: string): string | null {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return parsed.hostname || null;
  } catch {
    return null;
  }
}
