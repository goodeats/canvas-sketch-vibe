import type { ArtworkDetailRow, ArtworkRow, RecipeStore } from '@canvas-sketch-vibe/triangle-core/store';
import { StoreError } from '@canvas-sketch-vibe/triangle-core/store';
import {
  type ArtworkDetail,
  type ArtworkSummary,
  type ArtworksApi,
  parseArtworkVariantInput,
  parseCurationNotes
} from '../../shared/studio/artworks.js';

function toSummary(row: ArtworkRow): ArtworkSummary {
  return {
    id: row.id,
    recipe: row.recipe,
    revision: row.revision,
    seed: row.seed,
    engineVersion: row.engineVersion,
    itemCount: row.itemCount,
    pngWidth: row.pngWidth,
    canvasWidth: row.canvasWidth,
    canvasHeight: row.canvasHeight,
    curationNotes: row.curationNotes,
    createdAt: row.createdAt,
    variants: row.variants
  };
}

function toDetail(row: ArtworkDetailRow): ArtworkDetail {
  return {
    ...toSummary(row),
    recipeJson: row.recipeJson,
    collections: row.collections,
    offers: row.offers,
    publications: row.publications,
    campaigns: row.campaigns
  };
}

/** CRUD entry points the artwork routes call. Validation happens here, not in the page. */
export function createArtworks(store: RecipeStore): ArtworksApi {
  return {
    list() {
      return store.artwork.listArtworks().map(toSummary);
    },

    find(rollId) {
      try {
        return toDetail(store.artwork.getArtwork(rollId));
      } catch (error) {
        if (error instanceof StoreError) return null;
        throw error;
      }
    },

    saveCurationNotes(rollId, value) {
      store.artwork.saveCurationNotes(rollId, parseCurationNotes(value));
      return toDetail(store.artwork.getArtwork(rollId));
    },

    addVariant(rollId, form) {
      store.artwork.addVariant(rollId, parseArtworkVariantInput(form));
      return toDetail(store.artwork.getArtwork(rollId));
    },

    deleteVariant(rollId, variantId) {
      store.artwork.deleteVariant(rollId, variantId);
      return toDetail(store.artwork.getArtwork(rollId));
    }
  };
}
