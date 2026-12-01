import type {
  ImageGenerationCatalogResponse,
  PromptLibraryItem,
  PromptLibraryListResponse
} from '@shared/generation';
import type { RollFeedApi } from '@shared/rolls/feed';
import type { SharesApi } from '@shared/rolls/shares';
import type { SavedDesignsApi } from '@shared/saved-designs';
import type { SketchListItem } from '@shared/sketch';
import type { ArtworksApi } from '@shared/studio/artworks';
import type { CollectionsApi } from '@shared/studio/collections';
import type { OffersApi } from '@shared/studio/offers';

export type AuthenticatedUser = {
  id: string;
  username: string;
  name: string | null;
  email: string | null;
};

export type HostServices = {
  currentUser?: AuthenticatedUser;
  sketchService: {
    listSketches(): Promise<SketchListItem[]>;
    getSketch(id: string): Promise<SketchListItem | null>;
    createSketch(input: unknown): Promise<SketchListItem>;
    updateSketch(id: string, input: unknown): Promise<SketchListItem>;
    deleteSketch(id: string): Promise<void>;
    duplicateSketch(id: string, input: unknown): Promise<SketchListItem>;
    renameSketch(id: string, input: unknown): Promise<SketchListItem>;
  };
  imageGenerationService: {
    getCatalog(): ImageGenerationCatalogResponse;
    listLibrary(): Promise<PromptLibraryListResponse>;
    updateLibraryItem(id: string, input: unknown): Promise<PromptLibraryItem>;
    deleteLibraryItem(id: string): Promise<void>;
  };
  rollFeed: RollFeedApi;
  artworks: ArtworksApi;
  shares: SharesApi;
  collections: CollectionsApi;
  offers: OffersApi;
  savedDesigns: SavedDesignsApi;
};

declare module 'react-router' {
  interface AppLoadContext extends HostServices {}
}
