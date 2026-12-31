import { afterEach, expect, it, vi } from 'vitest';
import { fetchHuggingFaceCredits } from './huggingface-credits.js';
import { huggingFaceImageGenerationProvider as provider } from './huggingface-provider.js';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const input = { prompt: 'Blue sky', modelId: 'test' };
it('keeps setup details out of missing provider responses', async () => {
  vi.stubEnv('HF_TOKEN', '');
  await expect(provider.generateImage(input)).rejects.toThrow('Image generation is unavailable right now.');
  const credits = await fetchHuggingFaceCredits();
  expect(credits.status).toBe('not_configured');
  expect(credits.message).not.toMatch(/HF_TOKEN|\.env/);
});

it('does not echo provider diagnostics', async () => {
  vi.stubEnv('HF_TOKEN', 'test-only');
  vi.stubGlobal('fetch', async () => Response.json({ error: 'private diagnostic' }, { status: 403 }));
  await expect(provider.generateImage(input)).rejects.toThrow('Image generation is unavailable right now.');
});
