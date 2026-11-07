import type {
  ImageGenerationCatalogResponse,
  PromptLibraryItem,
  PromptLibraryListResponse
} from '@shared/generation';
import type { SketchListItem } from '@shared/sketch';

export type HostServices = {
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
};

declare module 'react-router' {
  interface AppLoadContext extends HostServices {}
}
