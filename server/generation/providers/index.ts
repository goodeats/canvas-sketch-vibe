import type { ImageGenerationProviderId } from '../../../shared/generation/index.js';
import { huggingFaceImageGenerationProvider } from './huggingface-provider.js';
import type { ImageGenerationProvider } from './types.js';

const providers: Record<ImageGenerationProviderId, ImageGenerationProvider> = {
  huggingface: huggingFaceImageGenerationProvider
};

export function getImageGenerationProvider(
  providerId: ImageGenerationProviderId
): ImageGenerationProvider {
  return providers[providerId];
}

export function listImageGenerationProviders(): ImageGenerationProvider[] {
  return Object.values(providers);
}
