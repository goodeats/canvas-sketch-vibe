import {
  DEFAULT_IMAGE_GENERATION_MODEL_ID,
  IMAGE_GENERATION_MODELS,
  type ImageGenerationCatalogResponse,
  type ImageGenerationModelSummary
} from '@shared/generation';
import posterPreviewUrl from '../../../../sketches/assets/example-image-mosaic/poster.png';

export const mockGenerationModels: ImageGenerationModelSummary[] = IMAGE_GENERATION_MODELS.map(
  (model) => ({
    id: model.id,
    label: model.label,
    providerId: model.providerId,
    isDefault: Boolean(model.isDefault)
  })
);

export const mockGenerationCatalogConfigured: ImageGenerationCatalogResponse = {
  models: mockGenerationModels,
  providers: [
    {
      id: 'huggingface',
      label: 'Hugging Face Inference',
      configured: true
    }
  ]
};

export const mockGenerationCatalogUnconfigured: ImageGenerationCatalogResponse = {
  models: mockGenerationModels,
  providers: [
    {
      id: 'huggingface',
      label: 'Hugging Face Inference',
      configured: false
    }
  ]
};

export const mockGenerationPrompt =
  'A geometric mosaic of warm sunset colors over a calm lake';

export const mockGenerationPreviewMeta = {
  width: 1024,
  height: 768,
  modelId: DEFAULT_IMAGE_GENERATION_MODEL_ID,
  prompt: mockGenerationPrompt
};

export const mockGenerationPreviewUrl = posterPreviewUrl;

export const generationNoopHandlers = {
  onGenerate: () => undefined,
  onDownload: () => undefined,
  onPromptChange: () => undefined,
  onModelIdChange: () => undefined
};
