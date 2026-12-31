import { StoreError } from '@canvas-sketch-vibe/triangle-core/store';
import sharp from 'sharp';
import type { RollHttpResult } from '../../shared/rolls/feed.js';
import { rollDownloadName } from '../../shared/rolls/feed.js';
import {
  isLandingSlug,
  type LandingsApi,
  landingImagePath,
  landingVisibility,
  type PublicLanding,
  SOCIAL_SIZE,
  storefrontHopPath
} from '../../shared/studio/landings.js';
import { getErrorMessage, getErrorStatus } from '../errors.js';
import type { AppStore, LandingBySlugRow } from '../persistence/index.js';
import { buildStoredRollExport } from './roll-feed-service.js';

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

function pickCta(row: LandingBySlugRow): string | null {
  const livePub = row.publications.find(
    (publication) =>
      publication.status === 'live' &&
      typeof publication.url === 'string' &&
      /^https?:\/\//i.test(publication.url.trim())
  );
  if (livePub) {
    return storefrontHopPath(livePub.id, {
      utmCampaign: row.landingSlug,
      utmContent: row.landingSlug
    });
  }
  const storefront = row.storefrontUrl?.trim() ?? '';
  if (/^https?:\/\//i.test(storefront)) {
    return storefront;
  }
  return null;
}

function renderWidth({ width, height }: LandingBySlugRow['artworks'][number]) {
  return Math.floor((1440 * width) / Math.max(width, height));
}

function toPublic(row: LandingBySlugRow, live: boolean): PublicLanding | null {
  const featured = row.artworks.find((a) => a.id === row.featuredRollId);
  if (!featured) return null;
  const ordered = [featured, ...row.artworks.filter((a) => a.id !== featured.id)];
  const fallback = ordered.length > 1 ? 'Artwork collection' : 'Artwork print';
  const headline =
    row.headline?.trim() || (/[-_]/.test(row.offerName) ? fallback : row.offerName.trim() || fallback);
  const body = row.body?.trim() || row.offerDescription.trim() || null;
  const ctaLabel = (row.ctaLabel?.trim() || 'Get this pack').trim();

  return {
    slug: row.landingSlug,
    live,
    headline,
    body,
    ctaLabel,
    ctaHref: pickCta(row),
    offer: {
      license: row.offerLicense,
      sizeSet: row.offerSizeSet,
      basePriceCents: row.offerBasePriceCents,
      currency: row.offerCurrency
    },
    artworks: ordered.map(({ id, width, height }, index) => {
      const pixels = renderWidth({ id, width, height });
      return {
        imagePath: landingImagePath(row.landingSlug) + (index ? '?artwork=' + encodeURIComponent(id) : ''),
        width: pixels,
        height: Math.max(1, Math.round((pixels * height) / width))
      };
    })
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

export function publicOffers(store: AppStore, rollId?: string) {
  return store.artwork.publishedLandingSlugs().flatMap((slug) => {
    const visible = resolveVisible(store, slug, false);
    if (!visible || (rollId && !visible.row.artworks.some((art) => art.id === rollId))) return [];
    const landing = toPublic(visible.row, true);
    return landing ? [{ slug, headline: landing.headline, imagePath: landingImagePath(slug) }] : [];
  });
}

/** Public landing pages for offer angles (PAT-231). */
export function createLandings(store: AppStore): LandingsApi {
  return {
    gallery: () => publicOffers(store),
    publicLanding(slug, { signedIn }) {
      const resolved = resolveVisible(store, slug, signedIn);
      if (!resolved) return null;
      return toPublic(resolved.row, resolved.live);
    },

    async publicPng(slug, { signedIn, artwork, social }) {
      try {
        const resolved = resolveVisible(store, slug, signedIn);
        const landing = resolved && toPublic(resolved.row, resolved.live);
        const id = artwork ?? resolved?.row.featuredRollId;
        const target = resolved?.row.artworks.find((a) => a.id === id);
        if (!landing || !target) {
          return { kind: 'json', status: 404, body: { message: 'Not found.' } };
        }
        const width = renderWidth(target);
        if (!width) return { kind: 'json', status: 404, body: { message: 'Not found.' } };
        const { pngBytes } = buildStoredRollExport(store, target.id, { format: 'png', width: String(width) });
        if (!pngBytes) throw new Error('Missing PNG render');
        const png = social
          ? await sharp(pngBytes)
              .resize({ ...SOCIAL_SIZE, fit: 'contain', background: 'white' })
              .png()
              .toBuffer()
          : pngBytes;
        return {
          kind: 'file',
          body: new Uint8Array(png),
          contentType: 'image/png',
          filename: rollDownloadName(landing.headline, 'artwork', 'png')
        };
      } catch (error) {
        return landingFailure(error, 'Could not load that image.');
      }
    }
  };
}
