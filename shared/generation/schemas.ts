import { z } from 'zod';
import {
  DEFAULT_IMAGE_GENERATION_MODEL_ID,
  IMAGE_GENERATION_MODELS,
  IMAGE_GENERATION_PROVIDERS,
  type ImageGenerationProviderId,
  MAX_IMAGE_GENERATION_PROMPT_LENGTH
} from './constants.js';
import type {
  PromptLibraryItem,
  PromptLibraryListResponse,
  UpdatePromptLibraryItemInput
} from './prompt-library.js';
import type { GenerateImageRequest, GenerateImageResponse, ImageGenerationCatalogResponse } from './types.js';

const modelIdValues = IMAGE_GENERATION_MODELS.map((model) => model.id) as [string, ...string[]];
const providerIdValues = Object.keys(IMAGE_GENERATION_PROVIDERS) as [
  ImageGenerationProviderId,
  ...ImageGenerationProviderId[]
];

export const generateImageRequestSchema = z.object({
  prompt: z
    .string()
    .trim()
    .min(1, 'Enter a prompt.')
    .max(
      MAX_IMAGE_GENERATION_PROMPT_LENGTH,
      `Prompt must be ${MAX_IMAGE_GENERATION_PROMPT_LENGTH} characters or fewer.`
    ),
  modelId: z.enum(modelIdValues).default(DEFAULT_IMAGE_GENERATION_MODEL_ID)
}) satisfies z.ZodType<GenerateImageRequest>;

export const imageGenerationModelSummarySchema = z.object({
  id: z.string(),
  label: z.string(),
  providerId: z.enum(providerIdValues),
  isDefault: z.boolean()
});

export const imageGenerationProviderSummarySchema = z.object({
  id: z.enum(providerIdValues),
  label: z.string(),
  configured: z.boolean()
});

export const imageGenerationCatalogResponseSchema = z.object({
  models: z.array(imageGenerationModelSummarySchema),
  providers: z.array(imageGenerationProviderSummarySchema)
}) satisfies z.ZodType<ImageGenerationCatalogResponse>;

export const generatedImagePayloadSchema = z.object({
  data: z.string(),
  mimeType: z.string(),
  width: z.number().int().positive(),
  height: z.number().int().positive()
});

export const promptLibraryItemSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  slug: z.string().min(1),
  prompt: z.string(),
  modelId: z.string(),
  providerId: z.enum(providerIdValues),
  starred: z.boolean(),
  filename: z.string(),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  mimeType: z.string(),
  sizeBytes: z.number().int().nonnegative(),
  createdAt: z.string(),
  updatedAt: z.string()
}) satisfies z.ZodType<PromptLibraryItem>;

export const generateImageResponseSchema = z.object({
  image: generatedImagePayloadSchema,
  meta: z.object({
    providerId: z.enum(providerIdValues),
    modelId: z.string(),
    prompt: z.string(),
    generatedAt: z.string()
  }),
  libraryItem: promptLibraryItemSchema
}) satisfies z.ZodType<GenerateImageResponse>;

export const promptLibraryListResponseSchema = z.object({
  items: z.array(promptLibraryItemSchema)
}) satisfies z.ZodType<PromptLibraryListResponse>;

export const updatePromptLibraryItemSchema = z
  .object({
    name: z.string().trim().min(1, 'Enter a name.').max(80).optional(),
    starred: z.boolean().optional()
  })
  .refine((value) => value.name !== undefined || value.starred !== undefined, {
    message: 'Provide a name or starred flag.'
  }) satisfies z.ZodType<UpdatePromptLibraryItemInput>;

export function parseUpdatePromptLibraryItemInput(input: unknown): UpdatePromptLibraryItemInput {
  return updatePromptLibraryItemSchema.parse(input);
}

export function parseGenerateImageRequest(input: unknown): GenerateImageRequest {
  return generateImageRequestSchema.parse(input);
}
