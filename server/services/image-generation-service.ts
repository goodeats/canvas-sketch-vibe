import { ZodError } from 'zod';
import {
  type GenerateImageResponse,
  type GenerationCreditsResponse,
  type ImageGenerationCatalogResponse,
  type PromptLibraryItem,
  type PromptLibraryListResponse,
  parseGenerateImageRequest,
  parseUpdatePromptLibraryItemInput,
  type UpdatePromptLibraryItemInput
} from '../../shared/generation/index.js';
import type { SketchAssetUploadResult } from '../../shared/sketch/assets.js';
import { readImageDimensions } from '../../shared/sketch/image-dimensions.js';
import { NotFoundError, ValidationError } from '../errors.js';
import {
  getImageGenerationModel,
  getImageGenerationProviderLabel,
  listImageGenerationModels
} from '../generation/config.js';
import { fetchHuggingFaceCredits } from '../generation/providers/huggingface-credits.js';
import { getImageGenerationProvider, listImageGenerationProviders } from '../generation/providers/index.js';
import {
  createPromptLibraryItem,
  deletePromptLibraryItem,
  getPromptLibraryItem,
  listPromptLibraryItems,
  readPromptLibraryAsset,
  updatePromptLibraryItem
} from '../repositories/file-prompt-library-repository.js';
import { writeSketchAsset } from '../repositories/file-sketch-asset-repository.js';
import { sketchService } from './sketch-service.js';

function formatValidationError(error: ZodError): string {
  return error.issues[0]?.message ?? 'Invalid request.';
}

export const imageGenerationService = {
  async getCredits(): Promise<GenerationCreditsResponse> {
    return fetchHuggingFaceCredits();
  },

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

  async listLibrary(): Promise<PromptLibraryListResponse> {
    return { items: await listPromptLibraryItems() };
  },

  async getLibraryItem(id: string): Promise<PromptLibraryItem> {
    const item = await getPromptLibraryItem(id);

    if (!item) {
      throw new NotFoundError('Prompt library item not found.');
    }

    return item;
  },

  async updateLibraryItem(id: string, input: unknown): Promise<PromptLibraryItem> {
    let patch: UpdatePromptLibraryItemInput;

    try {
      patch = parseUpdatePromptLibraryItemInput(input);
    } catch (error) {
      if (error instanceof ZodError) {
        throw new ValidationError(formatValidationError(error));
      }

      throw error;
    }

    try {
      return await updatePromptLibraryItem(id, patch);
    } catch (error) {
      if (error instanceof Error && error.message.includes('not found')) {
        throw new NotFoundError(error.message);
      }

      throw error;
    }
  },

  async deleteLibraryItem(id: string): Promise<void> {
    try {
      await deletePromptLibraryItem(id);
    } catch (error) {
      if (error instanceof Error && error.message.includes('not found')) {
        throw new NotFoundError(error.message);
      }

      throw error;
    }
  },

  async getLibraryAsset(filename: string): Promise<{ buffer: Buffer; mimeType: string }> {
    const item = (await listPromptLibraryItems()).find((entry) => entry.filename === filename);

    if (!item) {
      throw new NotFoundError('Prompt library asset not found.');
    }

    try {
      const buffer = await readPromptLibraryAsset(filename);
      return { buffer, mimeType: item.mimeType };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        throw new NotFoundError('Prompt library asset not found.');
      }

      throw error;
    }
  },

  async importLibraryItemToSketch(libraryId: string, sketchId: string): Promise<SketchAssetUploadResult> {
    const sketch = await sketchService.getSketch(sketchId);

    if (!sketch) {
      throw new NotFoundError('Sketch not found.');
    }

    const item = await getPromptLibraryItem(libraryId);

    if (!item) {
      throw new NotFoundError('Prompt library item not found.');
    }

    const buffer = await readPromptLibraryAsset(item.filename);
    const path = await writeSketchAsset(sketchId, item.filename, buffer, item.mimeType);

    return {
      path,
      width: item.width,
      height: item.height,
      mimeType: item.mimeType,
      sizeBytes: item.sizeBytes,
      originalFileName: item.filename,
      uploadedAt: new Date().toISOString()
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
    const generatedAt = new Date().toISOString();
    const libraryItem = await createPromptLibraryItem({
      prompt: request.prompt,
      modelId: model.id,
      providerId: model.providerId,
      buffer: result.buffer,
      mimeType: result.mimeType,
      width,
      height
    });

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
        generatedAt
      },
      libraryItem
    };
  }
};
