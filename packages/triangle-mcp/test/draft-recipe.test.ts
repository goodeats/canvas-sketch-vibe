import { parseRecipe } from '@canvas-sketch-vibe/triangle-core';
import { listPresets } from '@canvas-sketch-vibe/triangle-core/presets';
import { afterEach, expect, it, vi } from 'vitest';
import { draftRecipe } from '../src/tools/draft-recipe.js';

const recipe = parseRecipe(listPresets().find((p) => p.name === 'green-field')?.recipe);
const input = { prompt: 'green field', width: recipe.canvas.width, height: recipe.canvas.height };
function mockProvider(...answers: unknown[]) {
  vi.stubEnv('DEEPSEEK_API_KEY', 'test');
  const request = vi.fn(async (_url: string, _options: RequestInit) =>
    Response.json({ choices: [{ message: { content: JSON.stringify(answers.shift()) } }] })
  );
  vi.stubGlobal('fetch', request);
  return request;
}
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

it('returns the first valid recipe without another request', async () => {
  const request = mockProvider(recipe);
  expect((await draftRecipe(input)).structuredContent).toMatchObject({ recipe, warnings: [] });
  expect(request).toHaveBeenCalledTimes(1);
});
it('sends validation feedback before accepting a corrected draft', async () => {
  const request = mockProvider({ ...recipe, layers: [] }, recipe);
  expect((await draftRecipe(input)).structuredContent).toMatchObject({ recipe });
  const options = request.mock.calls[1];
  expect(JSON.parse(String(options?.[1].body)).messages.at(-1).content).toContain('layers');
});
it('stops after three invalid drafts', async () => {
  const request = mockProvider({}, {}, {});
  expect(await draftRecipe(input)).toMatchObject({
    isError: true,
    structuredContent: { error: { code: 'validation_failed', attempts: 3 } }
  });
  expect(request).toHaveBeenCalledTimes(3);
});
it('reports rate limiting without retrying', async () => {
  const request = mockProvider().mockResolvedValue(new Response(null, { status: 429 }));
  expect(await draftRecipe(input)).toMatchObject({
    isError: true,
    structuredContent: { error: { code: 'rate_limited' } }
  });
  expect(request).toHaveBeenCalledTimes(1);
});
