import { APP_BRAND } from '../brand.js';
import type { RollHttpResult } from '../rolls/feed.js';
import { CAMPAIGN_LANDING_SLUG_MAX } from './campaigns.js';

/** Public offer-angle landings (PAT-231). Real path `/o/:slug`, outside the signed-in shell. */
export const SOCIAL_SIZE = { width: 1200, height: 630 };
/** @deprecated Use `APP_BRAND` from `@shared/brand`. Kept as an alias for landings call sites. */
export const LANDING_BRAND = APP_BRAND;

/** Human-readable marketing slug: lowercase letters, digits, hyphens. */
const landingSlugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function isLandingSlug(value: string): boolean {
  return value.length > 0 && value.length <= CAMPAIGN_LANDING_SLUG_MAX && landingSlugPattern.test(value);
}

export function landingPath(slug: string): string {
  return `/o/${slug}`;
}

export function landingImagePath(slug: string): string {
  return `${landingPath(slug)}/image.png`;
}

/**
 * Absolute public URL for Studio copy/view actions.
 * Pass the current page origin (or staging host) from the caller — `shared/` stays headless.
 */
export function absoluteLandingUrl(slug: string, origin?: string): string {
  const path = landingPath(slug);
  if (origin && origin.trim() !== '') {
    return new URL(path, origin.endsWith('/') ? origin : `${origin}/`).toString();
  }
  return `https://traingles.com${path}`;
}

export type PublicLandingOfferFacts = {
  license: 'personal' | 'commercial';
  sizeSet: string[];
  basePriceCents: number | null;
  currency: string;
};

/** What the signed-out (or owner-preview) landing page may show. */
export type PublicLanding = {
  slug: string;
  /** False when the owner is previewing a draft / unpublished landing. */
  live: boolean;
  headline: string;
  body: string | null;
  ctaLabel: string;
  /** First-party hop when a live publication is linked; else a storefront URL or null. */
  ctaHref: string | null;
  offer: PublicLandingOfferFacts;
  artworks: { imagePath: string; width: number; height: number }[];
};

export type LandingVisibility = 'public' | 'preview' | 'hidden';

/**
 * Signed-out visitors only see published landings on active/completed campaigns.
 * Signed-in owners may preview any slug that exists (draft or unpublished).
 */
export function landingVisibility(input: {
  hasSlug: boolean;
  landingPublished: boolean;
  campaignStatus: 'draft' | 'active' | 'completed';
  signedIn: boolean;
}): LandingVisibility {
  if (!input.hasSlug) return 'hidden';
  const publiclyVisible =
    input.landingPublished && (input.campaignStatus === 'active' || input.campaignStatus === 'completed');
  if (publiclyVisible) return 'public';
  if (input.signedIn) return 'preview';
  return 'hidden';
}

export type StorefrontTrackingParams = {
  utmSource?: string | null;
  utmCampaign?: string | null;
  utmContent?: string | null;
  /** Publication referral_tag when present (raw value or `key=value` pairs). */
  referralTag?: string | null;
};

/**
 * Append standard UTM params and optional referral_tag onto a destination URL,
 * preserving any query params already present. Does not overwrite existing keys.
 */
export function appendStorefrontTrackingParams(
  destinationUrl: string,
  tracking: StorefrontTrackingParams
): string {
  let parsed: URL;
  try {
    parsed = new URL(destinationUrl);
  } catch {
    return destinationUrl;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return destinationUrl;

  const setIfAbsent = (key: string, value: string | null | undefined) => {
    if (!value || value.trim() === '') return;
    if (!parsed.searchParams.has(key)) parsed.searchParams.set(key, value.trim());
  };

  setIfAbsent('utm_source', tracking.utmSource ?? 'traingles');
  setIfAbsent('utm_campaign', tracking.utmCampaign);
  setIfAbsent('utm_content', tracking.utmContent);

  const referral = tracking.referralTag?.trim();
  if (referral) {
    if (referral.includes('=')) {
      for (const part of referral.split('&')) {
        const eq = part.indexOf('=');
        if (eq <= 0) continue;
        const key = part.slice(0, eq).trim();
        const value = part.slice(eq + 1).trim();
        if (!key || !value) continue;
        setIfAbsent(key, value);
      }
    } else {
      setIfAbsent('ref', referral);
    }
  }

  return parsed.toString();
}

/** Build the public hop path, optionally carrying UTM query params for the redirect. */
export function storefrontHopPath(
  publicationId: string,
  tracking?: Pick<StorefrontTrackingParams, 'utmCampaign' | 'utmContent'>
): string {
  const params = new URLSearchParams();
  params.set('utm_source', 'traingles');
  if (tracking?.utmCampaign?.trim()) params.set('utm_campaign', tracking.utmCampaign.trim());
  if (tracking?.utmContent?.trim()) params.set('utm_content', tracking.utmContent.trim());
  const query = params.toString();
  return `/go/${encodeURIComponent(publicationId)}${query ? `?${query}` : ''}`;
}

export interface LandingsApi {
  gallery(): { slug: string; headline: string; imagePath: string }[];
  publicLanding(slug: string, options: { signedIn: boolean }): PublicLanding | null;
  publicPng(
    slug: string,
    options: { signedIn: boolean; artwork?: string | null; social?: boolean }
  ): Promise<RollHttpResult>;
}
