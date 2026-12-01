import type {
  CampaignDetailRow,
  CampaignSummaryRow,
  RecipeStore
} from '@canvas-sketch-vibe/triangle-core/store';
import { StoreError } from '@canvas-sketch-vibe/triangle-core/store';
import {
  type CampaignDetail,
  type CampaignSummary,
  type CampaignsApi,
  parseCampaignInput,
  parseCampaignVariantInput
} from '../../shared/studio/campaigns.js';

function toSummary(row: CampaignSummaryRow): CampaignSummary {
  return {
    id: row.id,
    name: row.name,
    hypothesis: row.hypothesis,
    offerId: row.offerId,
    offerName: row.offerName,
    metricLabel: row.metricLabel,
    startDate: row.startDate,
    endDate: row.endDate,
    status: row.status,
    winnerVariantId: row.winnerVariantId,
    notes: row.notes,
    variantCount: row.variantCount,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt
  };
}

function toDetail(row: CampaignDetailRow): CampaignDetail {
  return {
    ...toSummary(row),
    variants: row.variants,
    offerArtworks: row.offerArtworks
  };
}

/** Campaign CRUD entry points the routes call. Validation happens here, not in the page. */
export function createCampaigns(store: RecipeStore): CampaignsApi {
  return {
    list() {
      return store.artwork.listCampaigns().map(toSummary);
    },

    find(campaignId) {
      try {
        return toDetail(store.artwork.getCampaign(campaignId));
      } catch (error) {
        if (error instanceof StoreError) return null;
        throw error;
      }
    },

    create(form) {
      return toDetail(store.artwork.createCampaign(parseCampaignInput(form)));
    },

    update(campaignId, form) {
      return toDetail(store.artwork.updateCampaign(campaignId, parseCampaignInput(form)));
    },

    delete(campaignId) {
      store.artwork.deleteCampaign(campaignId);
    },

    createVariant(campaignId, form) {
      return toDetail(store.artwork.createCampaignVariant(campaignId, parseCampaignVariantInput(form)));
    },

    updateVariant(campaignId, variantId, form) {
      return toDetail(
        store.artwork.updateCampaignVariant(campaignId, variantId, parseCampaignVariantInput(form))
      );
    },

    deleteVariant(campaignId, variantId) {
      return toDetail(store.artwork.deleteCampaignVariant(campaignId, variantId));
    },

    linkPublication(campaignId, variantId, publicationId) {
      return toDetail(store.artwork.linkCampaignPublication(campaignId, variantId, publicationId));
    },

    unlinkPublication(campaignId, variantId, publicationId) {
      return toDetail(store.artwork.unlinkCampaignPublication(campaignId, variantId, publicationId));
    },

    setWinner(campaignId, variantId) {
      return toDetail(store.artwork.setCampaignWinner(campaignId, variantId));
    }
  };
}
