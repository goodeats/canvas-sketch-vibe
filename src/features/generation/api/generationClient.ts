import type {
  GenerateImageRequest,
  GenerateImageResponse,
  ImageGenerationCatalogResponse
} from '@shared/generation';
import { requestJson } from '@features/sketches/api/http';

const JSON_HEADERS = {
  'Content-Type': 'application/json'
} as const;

export async function fetchGenerationCatalog(): Promise<ImageGenerationCatalogResponse> {
  return requestJson<ImageGenerationCatalogResponse>('/api/generation/models');
}

export async function generateImage(input: GenerateImageRequest): Promise<GenerateImageResponse> {
  return requestJson<GenerateImageResponse>('/api/generation/images', {
    method: 'POST',
    headers: JSON_HEADERS,
    body: JSON.stringify(input)
  });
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
