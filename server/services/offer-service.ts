import type { OfferDetailRow, OfferSummaryRow, RecipeStore } from '@canvas-sketch-vibe/triangle-core/store';
import { StoreError } from '@canvas-sketch-vibe/triangle-core/store';
import {
  type OfferComplianceStatus,
  type OfferDetail,
  type OfferSummary,
  type OffersApi,
  parseOfferInput,
  parseOfferRollId
} from '../../shared/studio/offers.js';

function toSummary(row: OfferSummaryRow): OfferSummary {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    format: row.format,
    license: row.license,
    sizeSet: row.sizeSet,
    complianceStatus: row.complianceStatus as OfferComplianceStatus | null,
    basePriceCents: row.basePriceCents,
    currency: row.currency,
    artworkCount: row.artworkCount,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt
  };
}

function toDetail(row: OfferDetailRow): OfferDetail {
  return {
    ...toSummary(row),
    artworks: row.artworks,
    publications: row.publications,
    campaigns: row.campaigns
  };
}

/** Offer CRUD entry points the routes call. Validation happens here, not in the page. */
export function createOffers(store: RecipeStore): OffersApi {
  return {
    list() {
      return store.artwork.listOffers().map(toSummary);
    },

    find(offerId) {
      try {
        return toDetail(store.artwork.getOffer(offerId));
      } catch (error) {
        if (error instanceof StoreError) return null;
        throw error;
      }
    },

    create(form) {
      const input = parseOfferInput(form);
      const rollId = parseOfferRollId(form.rollId);
      return toDetail(store.artwork.createOffer(input, [rollId]));
    },

    update(offerId, form) {
      return toDetail(store.artwork.updateOffer(offerId, parseOfferInput(form)));
    },

    delete(offerId) {
      store.artwork.deleteOffer(offerId);
    },

    addArtwork(offerId, rollId) {
      return toDetail(store.artwork.addRollToOffer(offerId, rollId));
    },

    removeArtwork(offerId, rollId) {
      return toDetail(store.artwork.removeRollFromOffer(offerId, rollId));
    }
  };
}
