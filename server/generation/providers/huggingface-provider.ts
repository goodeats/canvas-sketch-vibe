/**
 * Hugging Face Inference Providers image generation.
 *
 * Token setup: HF_TOKEN needs inference.serverless.write for generation and billing.read
 * for credits display. See `server/generation/providers/huggingfaceCredits.ts` and `.env.example`.
 */
import {
  IMAGE_GENERATION_REQUEST_TIMEOUT_MS,
  type ImageGenerationProviderId,
  type ImageGenerationProviderInput,
  type ImageGenerationProviderResult
} from '../../../shared/generation/index.js';
import { ProviderError } from '../../errors.js';
import type { ImageGenerationProvider } from './types.js';

const HF_ROUTER_BASE_URL = 'https://router.huggingface.co/hf-inference/models';

interface HuggingFaceErrorPayload {
  error?: string;
  estimated_time?: number;
}

function resolveHuggingFaceErrorMessage(status: number, payload: HuggingFaceErrorPayload): string {
  const detail = payload.error?.trim();

  switch (status) {
    case 401:
      return 'Invalid Hugging Face token. Check HF_TOKEN in your .env file.';
    case 402:
      return 'Hugging Face credits exhausted. Add credits or wait for the monthly reset.';
    case 403:
      return detail ?? 'Hugging Face rejected the request. Check token permissions.';
    case 400:
      return detail ?? 'Hugging Face rejected the request format.';
    case 429:
      return 'Hugging Face rate limit reached. Wait a moment and try again.';
    case 503:
      if (payload.estimated_time) {
        return `Model is loading (~${Math.ceil(payload.estimated_time)}s). Try again shortly.`;
      }
      return detail ?? 'Model is loading. Try again in a few seconds.';
    default:
      return detail ?? 'Hugging Face image generation failed.';
  }
}

function resolveMimeType(contentType: string | null): string {
  const normalized = contentType?.split(';')[0]?.trim().toLowerCase();

  if (normalized === 'image/jpeg' || normalized === 'image/png' || normalized === 'image/webp') {
    return normalized;
  }

  return 'image/png';
}

export class HuggingFaceImageGenerationProvider implements ImageGenerationProvider {
  readonly id: ImageGenerationProviderId = 'huggingface';

  isConfigured(): boolean {
    return Boolean(process.env.HF_TOKEN?.trim());
  }

  async generateImage(input: ImageGenerationProviderInput): Promise<ImageGenerationProviderResult> {
    const apiKey = process.env.HF_TOKEN?.trim();

    if (!apiKey) {
      throw new ProviderError(
        'Hugging Face is not configured. Set HF_TOKEN in your .env file.',
        503,
        this.id
      );
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), IMAGE_GENERATION_REQUEST_TIMEOUT_MS);

    try {
      const response = await fetch(`${HF_ROUTER_BASE_URL}/${encodeURIComponent(input.modelId)}`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
          Accept: 'image/png'
        },
        body: JSON.stringify({
          inputs: input.prompt,
          parameters: input.providerParameters ?? {}
        }),
        signal: controller.signal
      });

      if (!response.ok) {
        const errorText = await response.text().catch(() => '');
        const payload = (() => {
          try {
            return JSON.parse(errorText) as HuggingFaceErrorPayload;
          } catch {
            return { error: errorText.trim() || undefined };
          }
        })();
        throw new ProviderError(
          resolveHuggingFaceErrorMessage(response.status, payload),
          response.status === 503 ? 503 : response.status >= 500 ? 502 : response.status,
          this.id
        );
      }

      const buffer = Buffer.from(await response.arrayBuffer());
      const mimeType = resolveMimeType(response.headers.get('content-type'));

      if (buffer.length === 0) {
        throw new ProviderError('Hugging Face returned an empty image.', 502, this.id);
      }

      return { buffer, mimeType };
    } catch (error) {
      if (error instanceof ProviderError) {
        throw error;
      }

      if (error instanceof Error && error.name === 'AbortError') {
        throw new ProviderError(
          'Image generation timed out. Try a faster model or try again.',
          504,
          this.id
        );
      }

      throw new ProviderError(
        error instanceof Error ? error.message : 'Hugging Face request failed.',
        502,
        this.id
      );
    } finally {
      clearTimeout(timeout);
    }
  }
}

export const huggingFaceImageGenerationProvider = new HuggingFaceImageGenerationProvider();
