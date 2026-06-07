import type {
  GenerateImageRequest,
  GenerateImageResponse,
  GenerationCreditsResponse,
  ImageGenerationCatalogResponse,
  PromptLibraryItem,
  PromptLibraryListResponse,
  UpdatePromptLibraryItemInput
} from '@shared/generation';
import type { SketchAssetUploadResult } from '@shared/sketch';
import { requestJson } from '@features/sketches/api/http';

const JSON_HEADERS = {
  'Content-Type': 'application/json'
} as const;

export async function fetchGenerationCatalog(): Promise<ImageGenerationCatalogResponse> {
  return requestJson<ImageGenerationCatalogResponse>('/api/generation/models');
}

export async function fetchGenerationCredits(): Promise<GenerationCreditsResponse> {
  return requestJson<GenerationCreditsResponse>('/api/generation/credits');
}

export async function fetchPromptLibrary(): Promise<PromptLibraryListResponse> {
  return requestJson<PromptLibraryListResponse>('/api/generation/library');
}

export async function generateImage(input: GenerateImageRequest): Promise<GenerateImageResponse> {
  return requestJson<GenerateImageResponse>('/api/generation/images', {
    method: 'POST',
    headers: JSON_HEADERS,
    body: JSON.stringify(input)
  });
}

export async function updatePromptLibraryItem(
  id: string,
  input: UpdatePromptLibraryItemInput
): Promise<PromptLibraryItem> {
  return requestJson<PromptLibraryItem>(`/api/generation/library/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: JSON_HEADERS,
    body: JSON.stringify(input)
  });
}

export async function deletePromptLibraryItem(id: string): Promise<void> {
  await requestJson<void>(`/api/generation/library/${encodeURIComponent(id)}`, {
    method: 'DELETE'
  });
}

export async function importPromptLibraryItemToSketch(
  sketchId: string,
  libraryId: string
): Promise<SketchAssetUploadResult> {
  return requestJson<SketchAssetUploadResult>(
    `/api/sketches/${encodeURIComponent(sketchId)}/assets/from-library/${encodeURIComponent(libraryId)}`,
    { method: 'POST' }
  );
}

export function generatedImageToBlobUrl(image: GenerateImageResponse['image']): string {
  const binary = atob(image.data);
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
  const blob = new Blob([bytes], { type: image.mimeType });
  return URL.createObjectURL(blob);
}

export function buildGeneratedImageFilename(
  meta: GenerateImageResponse['meta'],
  mimeType: string
): string {
  const extension = mimeType === 'image/jpeg' ? 'jpg' : mimeType === 'image/webp' ? 'webp' : 'png';
  const slug = meta.prompt
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);

  return `generated-${slug || 'image'}.${extension}`;
}
