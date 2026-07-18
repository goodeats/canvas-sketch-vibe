import type { ImageGenerationProviderId } from './constants.js';
import type { PromptLibraryItem } from './prompt-library.js';

export interface ImageGenerationModelSummary {
  id: string;
  label: string;
  providerId: ImageGenerationProviderId;
  isDefault: boolean;
}

export interface ImageGenerationProviderSummary {
  id: ImageGenerationProviderId;
  label: string;
  configured: boolean;
}

export interface ImageGenerationCatalogResponse {
  models: ImageGenerationModelSummary[];
  providers: ImageGenerationProviderSummary[];
}

export interface GenerateImageRequest {
  prompt: string;
  modelId: string;
}

export interface GeneratedImagePayload {
  data: string;
  mimeType: string;
  width: number;
  height: number;
}

export interface GenerateImageResponseMeta {
  providerId: ImageGenerationProviderId;
  modelId: string;
  prompt: string;
  generatedAt: string;
}

export interface GenerateImageResponse {
  image: GeneratedImagePayload;
  meta: GenerateImageResponseMeta;
  libraryItem: PromptLibraryItem;
}

export interface ImageGenerationProviderInput {
  prompt: string;
  modelId: string;
  providerParameters?: Record<string, unknown>;
}

export interface ImageGenerationProviderResult {
  buffer: Buffer;
  mimeType: string;
}
