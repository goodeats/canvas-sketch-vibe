import { ZodError } from 'zod';
import { readImageDimensions } from '../../shared/sketch/imageDimensions.js';
import {
  parseGenerateImageRequest,
  type GenerateImageResponse,
  type ImageGenerationCatalogResponse
} from '../../shared/generation/index.js';
import { ValidationError } from '../errors.js';
import { getImageGenerationProviderLabel, getImageGenerationModel, listImageGenerationModels } from '../generation/config.js';
import { getImageGenerationProvider, listImageGenerationProviders } from '../generation/providers/index.js';

function formatValidationError(error: ZodError): string {
  return error.issues[0]?.message ?? 'Invalid request.';
}

export const imageGenerationService = {
  getCatalog(): ImageGenerationCatalogResponse {
    return {
      models: listImageGenerationModels().map((model) => ({
        id: model.id,
        label: model.label,
        providerId: model.providerId,
        isDefault: Boolean(model.isDefault)
      })),
      providers: listImageGenerationProviders().map((provider) => ({
        id: provider.id,
        label: getImageGenerationProviderLabel(provider.id),
        configured: provider.isConfigured()
      }))
    };
  },

  async generateImage(input: unknown): Promise<GenerateImageResponse> {
    let request;

    try {
      request = parseGenerateImageRequest(input);
    } catch (error) {
      if (error instanceof ZodError) {
        throw new ValidationError(formatValidationError(error));
      }

      throw error;
    }

    const model = getImageGenerationModel(request.modelId);

    if (!model) {
      throw new ValidationError('Unknown model.');
    }

    const provider = getImageGenerationProvider(model.providerId);
    const result = await provider.generateImage({
      prompt: request.prompt,
      modelId: model.id,
      providerParameters: model.providerParameters
    });

    const { width, height } = readImageDimensions(result.buffer, result.mimeType);

    return {
      image: {
        data: result.buffer.toString('base64'),
        mimeType: result.mimeType,
        width,
        height
      },
      meta: {
        providerId: model.providerId,
        modelId: model.id,
        prompt: request.prompt,
        generatedAt: new Date().toISOString()
      }
    };
  }
};
