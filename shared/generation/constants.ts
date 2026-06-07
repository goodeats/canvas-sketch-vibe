export const IMAGE_GENERATION_PROVIDERS = {
  huggingface: {
    id: 'huggingface',
    label: 'Hugging Face Inference'
  }
} as const;

export type ImageGenerationProviderId = keyof typeof IMAGE_GENERATION_PROVIDERS;

export interface ImageGenerationModelConfig {
  id: string;
  label: string;
  providerId: ImageGenerationProviderId;
  isDefault?: boolean;
  providerParameters?: Record<string, unknown>;
}

export const IMAGE_GENERATION_MODELS: ImageGenerationModelConfig[] = [
  {
    id: 'black-forest-labs/FLUX.1-schnell',
    label: 'FLUX.1 Schnell (fast)',
    providerId: 'huggingface',
    isDefault: true,
    providerParameters: {
      num_inference_steps: 5
    }
  },
  {
    id: 'black-forest-labs/FLUX.1-dev',
    label: 'FLUX.1 Dev (quality)',
    providerId: 'huggingface'
  }
];

export const DEFAULT_IMAGE_GENERATION_MODEL_ID =
  IMAGE_GENERATION_MODELS.find((model) => model.isDefault)?.id ??
  IMAGE_GENERATION_MODELS[0].id;

export const MAX_IMAGE_GENERATION_PROMPT_LENGTH = 1000;

export const IMAGE_GENERATION_REQUEST_TIMEOUT_MS = 120_000;
