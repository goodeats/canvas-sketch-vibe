import type {
  GenerateImageResponse,
  GenerationCreditsResponse,
  ImageGenerationCatalogResponse,
  PromptLibraryItem,
  PromptLibraryListResponse
} from '@shared/generation';
import type { RollFeedApi } from '@shared/rolls/feed';
import type { SharesApi } from '@shared/rolls/shares';
import type { SavedDesignsApi } from '@shared/saved-designs';
import type { SketchAssetUploadResult, SketchListItem } from '@shared/sketch';
import type { ArtworksApi } from '@shared/studio/artworks';
import type { CampaignsApi } from '@shared/studio/campaigns';
import type { CollectionsApi } from '@shared/studio/collections';
import type { LandingsApi } from '@shared/studio/landings';
import type { OffersApi } from '@shared/studio/offers';
import type { PublicationsApi } from '@shared/studio/publications';
import type { TemplateRecord } from '@shared/templates';
import type { AuthApi } from '../server/auth/create-auth-api.js';

export type AuthenticatedUser = {
  id: string;
  username: string;
  name: string | null;
  email: string | null;
};

export type HostServices = {
  downloadBackup?: () => Promise<Response>;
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
  templateService: {
    listTemplates(): Promise<TemplateRecord[]>;
    getTemplate(id: string): Promise<TemplateRecord | null>;
    createTemplate(input: unknown): Promise<TemplateRecord>;
    updateTemplate(id: string, input: unknown): Promise<TemplateRecord>;
    duplicateTemplate(id: string, input: unknown): Promise<TemplateRecord>;
    renameTemplate(id: string, input: unknown): Promise<TemplateRecord>;
    deleteTemplate(id: string): Promise<void>;
  };
  sketchAssetService: {
    uploadAsset(sketchId: string, request: Request): Promise<SketchAssetUploadResult>;
    getAsset(sketchId: string, filename: string): Promise<{ buffer: Buffer; mimeType: string }>;
    deleteAsset(sketchId: string, filename: string): Promise<void>;
  };
  imageGenerationService: {
    getCatalog(): ImageGenerationCatalogResponse;
    getCredits(): Promise<GenerationCreditsResponse>;
    listLibrary(): Promise<PromptLibraryListResponse>;
    getLibraryAsset(filename: string): Promise<{ buffer: Buffer; mimeType: string }>;
    updateLibraryItem(id: string, input: unknown): Promise<PromptLibraryItem>;
    deleteLibraryItem(id: string): Promise<void>;
    generateImage(input: unknown): Promise<GenerateImageResponse>;
    importLibraryItemToSketch(libraryId: string, sketchId: string): Promise<SketchAssetUploadResult>;
  };
  batches: ReturnType<typeof import('../server/services/batch-service.js').createBatches>;
  rollFeed: RollFeedApi;
  artworks: ArtworksApi;
  shares: SharesApi;
  collections: CollectionsApi;
  offers: OffersApi;
  publications: PublicationsApi;
  campaigns: CampaignsApi;
  landings: LandingsApi;
  savedDesigns: SavedDesignsApi;
  /** Present when GitHub OAuth env is configured (always in production). */
  auth?: AuthApi;
};

declare module 'react-router' {
  interface AppLoadContext extends HostServices {}
}
