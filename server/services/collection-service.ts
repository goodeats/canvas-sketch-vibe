import type {
  CollectionDetailRow,
  CollectionSummaryRow,
  RecipeStore
} from '@canvas-sketch-vibe/triangle-core/store';
import { StoreError } from '@canvas-sketch-vibe/triangle-core/store';
import {
  type CollectionDetail,
  type CollectionSummary,
  type CollectionsApi,
  parseCollectionInput
} from '../../shared/studio/collections.js';

function toSummary(row: CollectionSummaryRow): CollectionSummary {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    tags: row.tags,
    keywords: row.keywords,
    artworkCount: row.artworkCount,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt
  };
}

function toDetail(row: CollectionDetailRow): CollectionDetail {
  return { ...toSummary(row), artworks: row.artworks };
}

/** Collection CRUD entry points the routes call. Validation happens here, not in the page. */
export function createCollections(store: RecipeStore): CollectionsApi {
  return {
    list() {
      return store.artwork.listCollections().map(toSummary);
    },

    find(collectionId) {
      try {
        return toDetail(store.artwork.getCollection(collectionId));
      } catch (error) {
        if (error instanceof StoreError) return null;
        throw error;
      }
    },

    create(form) {
      return toDetail(store.artwork.createCollection(parseCollectionInput(form)));
    },

    update(collectionId, form) {
      return toDetail(store.artwork.updateCollection(collectionId, parseCollectionInput(form)));
    },

    delete(collectionId) {
      store.artwork.deleteCollection(collectionId);
    },

    addArtwork(collectionId, rollId) {
      return toDetail(store.artwork.addRollToCollection(collectionId, rollId));
    },

    removeArtwork(collectionId, rollId) {
      return toDetail(store.artwork.removeRollFromCollection(collectionId, rollId));
    }
  };
}
