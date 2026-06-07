import type {
  ImageGenerationProviderId,
  ImageGenerationProviderInput,
  ImageGenerationProviderResult
} from '../../../shared/generation/index.js';

export interface ImageGenerationProvider {
  readonly id: ImageGenerationProviderId;
  isConfigured(): boolean;
  generateImage(input: ImageGenerationProviderInput): Promise<ImageGenerationProviderResult>;
}
