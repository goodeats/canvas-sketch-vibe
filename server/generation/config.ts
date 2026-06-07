import {
  IMAGE_GENERATION_MODELS,
  IMAGE_GENERATION_PROVIDERS,
  type ImageGenerationModelConfig,
  type ImageGenerationProviderId
} from '../../shared/generation/index.js';

export function getImageGenerationModel(modelId: string): ImageGenerationModelConfig | undefined {
  return IMAGE_GENERATION_MODELS.find((model) => model.id === modelId);
}

export function listImageGenerationModels(): ImageGenerationModelConfig[] {
  return IMAGE_GENERATION_MODELS;
}

export function getImageGenerationProviderLabel(providerId: ImageGenerationProviderId): string {
  return IMAGE_GENERATION_PROVIDERS[providerId]?.label ?? providerId;
}
