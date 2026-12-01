import type {
  PublicationDetailRow,
  PublicationSummaryRow,
  RecipeStore
} from '@canvas-sketch-vibe/triangle-core/store';
import { StoreError } from '@canvas-sketch-vibe/triangle-core/store';
import { computeDashboardMetrics } from '../../shared/studio/dashboard-metrics.js';
import {
  type PublicationDetail,
  type PublicationSummary,
  type PublicationsApi,
  parsePublicationInput
} from '../../shared/studio/publications.js';

function toSummary(row: PublicationSummaryRow): PublicationSummary {
  return {
    id: row.id,
    type: row.type,
    channel: row.channel,
    url: row.url,
    status: row.status,
    publishedAt: row.publishedAt,
    priceCents: row.priceCents,
    feesCents: row.feesCents,
    netCents: row.netCents,
    visits: row.visits,
    favorites: row.favorites,
    orders: row.orders,
    clicks: row.clicks,
    referralTag: row.referralTag,
    renewsAt: row.renewsAt,
    notes: row.notes,
    rollId: row.rollId,
    offerId: row.offerId,
    targetOfferId: row.targetOfferId,
    subjectLabel: row.subjectLabel,
    targetOfferLabel: row.targetOfferLabel,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt
  };
}

function toDetail(row: PublicationDetailRow): PublicationDetail {
  return { ...toSummary(row), campaigns: row.campaigns };
}

/** Publication CRUD entry points the routes call. Validation happens here, not in the page. */
export function createPublications(store: RecipeStore): PublicationsApi {
  return {
    list() {
      return store.artwork.listPublications().map(toSummary);
    },

    find(publicationId) {
      try {
        return toDetail(store.artwork.getPublication(publicationId));
      } catch (error) {
        if (error instanceof StoreError) return null;
        throw error;
      }
    },

    create(form) {
      return toDetail(store.artwork.createPublication(parsePublicationInput(form)));
    },

    update(publicationId, form) {
      return toDetail(store.artwork.updatePublication(publicationId, parsePublicationInput(form)));
    },

    delete(publicationId) {
      store.artwork.deletePublication(publicationId);
    },

    dashboardMetrics() {
      const source = store.artwork.getDashboardMetricsSource();
      return computeDashboardMetrics({
        publications: source.publications.map((row) => ({
          id: row.id,
          channel: row.channel,
          type: row.type,
          status: row.status,
          publishedAt: row.publishedAt,
          netCents: row.netCents,
          visits: row.visits,
          orders: row.orders,
          referralTag: row.referralTag,
          rollId: row.rollId,
          offerId: row.offerId,
          targetOfferId: row.targetOfferId,
          subjectLabel: row.subjectLabel
        })),
        offerNames: source.offerNames,
        offerRolls: source.offerRolls,
        collections: source.collections
      });
    }
  };
}
