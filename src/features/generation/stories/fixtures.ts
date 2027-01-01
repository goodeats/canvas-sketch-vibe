import {
  DEFAULT_IMAGE_GENERATION_MODEL_ID,
  type GenerationCreditsResponse,
  HF_FREE_MONTHLY_CREDITS_USD,
  IMAGE_GENERATION_MODELS,
  type ImageGenerationCatalogResponse,
  type ImageGenerationModelSummary
} from '@shared/generation';
import posterPreviewUrl from '../../../../sketches/assets/example-image-mosaic/poster.png';

export const mockGenerationModels: ImageGenerationModelSummary[] = IMAGE_GENERATION_MODELS.map((model) => ({
  id: model.id,
  label: model.label,
  providerId: model.providerId,
  isDefault: Boolean(model.isDefault)
}));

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

export const mockGenerationCreditsAvailable: GenerationCreditsResponse = {
  providerId: 'huggingface',
  status: 'available',
  account: { username: 'demo-user', isPro: false },
  monthlyAllowanceUsd: HF_FREE_MONTHLY_CREDITS_USD,
  usedUsd: 0.03,
  remainingUsd: 0.07,
  percentUsed: 30,
  period: {
    start: '2026-06-01T00:00:00.000Z',
    end: '2026-07-01T00:00:00.000Z'
  },
  links: {
    billing: 'https://huggingface.co/settings/billing',
    inferenceProviders: 'https://huggingface.co/settings/inference-providers/overview',
    tokenSettings: 'https://huggingface.co/settings/tokens',
    docs: 'https://huggingface.co/docs/inference-providers/pricing'
  },
  fetchedAt: '2026-06-07T12:00:00.000Z'
};

export const mockGenerationCreditsPermissionRequired: GenerationCreditsResponse = {
  providerId: 'huggingface',
  status: 'permission_required',
  account: { username: 'demo-user', isPro: false },
  message: 'Enable billing.read on HF_TOKEN to show credits.',
  links: mockGenerationCreditsAvailable.links,
  fetchedAt: '2026-06-07T12:00:00.000Z'
};

export const mockGenerationPrompt = 'A geometric mosaic of warm sunset colors over a calm lake';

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

export const savedPrompt = {
  ...mockGenerationPreviewMeta,
  id: 'lake',
  name: 'Lake sunset',
  slug: 'lake-sunset',
  providerId: 'huggingface',
  starred: true,
  filename: 'lake.png',
  mimeType: 'image/png',
  sizeBytes: 1024,
  createdAt: '2026-06-01T00:00:00Z',
  updatedAt: '2026-06-01T00:00:00Z'
};
