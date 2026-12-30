import { StoreError } from '@canvas-sketch-vibe/triangle-core/store';
import type { RollHttpResult } from '../../shared/rolls/feed.js';
import { rollDownloadName } from '../../shared/rolls/feed.js';
import {
  isLandingSlug,
  type LandingsApi,
  landingImagePath,
  landingVisibility,
  type PublicLanding,
  storefrontHopPath
} from '../../shared/studio/landings.js';
import { getErrorMessage, getErrorStatus } from '../errors.js';
import type { AppStore, LandingBySlugRow } from '../persistence/index.js';

function landingFailure(error: unknown, fallback: string): RollHttpResult {
  if (error instanceof StoreError) {
    return { kind: 'json', status: error.status, body: { message: error.message } };
  }
  return {
    kind: 'json',
    status: getErrorStatus(error),
    body: { message: getErrorMessage(error, fallback) }
  };
}

function pickCta(row: LandingBySlugRow): { href: string | null; publicationId: string | null } {
  const livePub = row.publications.find(
    (publication) =>
      publication.status === 'live' &&
      typeof publication.url === 'string' &&
      /^https?:\/\//i.test(publication.url.trim())
  );
  if (livePub) {
    return {
      publicationId: livePub.id,
      href: storefrontHopPath(livePub.id, {
        utmCampaign: row.campaignName,
        utmContent: row.landingSlug
      })
    };
  }
  const storefront = row.storefrontUrl?.trim() ?? '';
  if (/^https?:\/\//i.test(storefront)) {
    return { href: storefront, publicationId: null };
  }
  return { href: null, publicationId: null };
}

function toPublic(row: LandingBySlugRow, live: boolean): PublicLanding | null {
  if (!row.featuredRollId || row.pngWidth == null) return null;
  const headline = (row.headline?.trim() || row.offerName).trim();
  const body = row.body?.trim() || row.offerDescription.trim() || null;
  const ctaLabel = (row.ctaLabel?.trim() || 'Get this pack').trim();
  const { href, publicationId } = pickCta(row);
  const canvasWidth = row.canvasWidth ?? row.pngWidth;
  const canvasHeight = row.canvasHeight ?? row.pngWidth;
  return {
    slug: row.landingSlug,
    live,
    headline,
    body,
    ctaLabel,
    ctaHref: href,
    offer: {
      name: row.offerName,
      license: row.offerLicense,
      sizeSet: row.offerSizeSet,
      basePriceCents: row.offerBasePriceCents,
      currency: row.offerCurrency
    },
    campaignName: row.campaignName,
    angleName: row.angleName,
    imagePath: landingImagePath(row.landingSlug),
    pngWidth: row.pngWidth,
    canvasWidth,
    canvasHeight,
    publicationId
  };
}

function resolveVisible(
  store: AppStore,
  slug: string,
  signedIn: boolean
): { row: LandingBySlugRow; live: boolean } | null {
  if (!isLandingSlug(slug)) return null;
  const row = store.artwork.getLandingBySlug(slug);
  if (!row) return null;
  const visibility = landingVisibility({
    hasSlug: true,
    landingPublished: row.landingPublished,
    campaignStatus: row.campaignStatus,
    signedIn
  });
  if (visibility === 'hidden') return null;
  return { row, live: visibility === 'public' };
}

/** Public landing pages for offer angles (PAT-231). */
export function createLandings(store: AppStore): LandingsApi {
  return {
    publicLanding(slug, { signedIn }) {
      const resolved = resolveVisible(store, slug, signedIn);
      if (!resolved) return null;
      return toPublic(resolved.row, resolved.live);
    },

    publicPng(slug, { signedIn }) {
      try {
        const resolved = resolveVisible(store, slug, signedIn);
        if (!resolved?.row.featuredRollId) {
          return { kind: 'json', status: 404, body: { message: 'Not found.' } };
        }
        const { png } = store.getRollPng(resolved.row.featuredRollId);
        return {
          kind: 'file',
          body: new Uint8Array(png),
          contentType: 'image/png',
          filename: rollDownloadName(resolved.row.offerName, resolved.row.landingSlug, 'png')
        };
      } catch (error) {
        return landingFailure(error, 'Could not load that image.');
      }
    }
  };
}
