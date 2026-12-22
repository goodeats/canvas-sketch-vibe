import { parseRecipe } from '@canvas-sketch-vibe/triangle-core';
import { listPresets } from '@canvas-sketch-vibe/triangle-core/presets';
import { afterEach, expect, it, vi } from 'vitest';
import { openAppStore } from '../../../server/persistence/index.js';
import { draftRecipe, tweakRecipe } from '../src/tools/draft-recipe.js';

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

const instruction = 'Make the background black';
const edit = {
  recipe: { ...recipe, canvas: { ...recipe.canvas, background: '#000000' } },
  summary: 'Changed the background to black.'
};
it('edits an inline recipe and returns a summary', async () => {
  const request = mockProvider(edit);
  expect((await tweakRecipe({ recipe, instruction }, openAppStore)).structuredContent).toEqual({
    ...edit,
    warnings: []
  });
  expect(JSON.parse(JSON.parse(String(request.mock.calls[0]?.[1].body)).messages[1].content)).toEqual({
    recipe,
    instruction
  });
});
it('uses the original roll revision and retries an invalid edit', async ({ onTestFinished }) => {
  const store = openAppStore(':memory:');
  onTestFinished(() => store.close());
  const { revisionId, engineVersion } = store.saveRecipe(recipe).revision;
  const roll = store.addRoll({
    revisionId,
    engineVersion,
    seed: 'seed',
    itemCount: 1,
    png: Buffer.from('png'),
    pngWidth: 64
  });
  store.saveRecipe({ ...recipe, canvas: { ...recipe.canvas, width: 500 } });
  const request = mockProvider({ ...edit, recipe: { ...recipe, layers: [] } }, edit);
  expect((await tweakRecipe({ rollId: roll.id, instruction }, () => store)).structuredContent).toEqual({
    ...edit,
    warnings: []
  });
  const messages = JSON.parse(String(request.mock.calls[1]?.[1].body)).messages;
  expect(JSON.parse(messages[1].content).recipe).toEqual(recipe);
  expect(messages.at(-1).content).toContain('layers');
});
it('rejects missing rolls before calling DeepSeek', async ({ onTestFinished }) => {
  const store = openAppStore(':memory:');
  onTestFinished(() => store.close());
  const request = mockProvider();
  expect(await tweakRecipe({ rollId: 'missing', instruction }, () => store)).toMatchObject({
    isError: true,
    structuredContent: { error: { code: 'reference_error', attempts: 0 } }
  });
  expect(request).not.toHaveBeenCalled();
});

function completionResponse(content: string, finish_reason = 'stop') {
  return Response.json({ choices: [{ message: { content }, finish_reason }] });
}

it('accepts a fenced recipe with surrounding whitespace', async () => {
  mockProvider().mockResolvedValueOnce(
    completionResponse('  ```json\n' + JSON.stringify(recipe) + '\n```  ')
  );
  expect((await draftRecipe(input)).structuredContent).toMatchObject({ recipe });
});

it('requests a smaller draft on length even if the object parses', async () => {
  const request = mockProvider(recipe).mockResolvedValueOnce(
    completionResponse(JSON.stringify(recipe), 'length')
  );
  expect((await draftRecipe(input)).structuredContent).toMatchObject({ recipe });
  const retry = JSON.parse(String(request.mock.calls[1]?.[1].body));
  expect(retry.messages.at(-1).content).toMatch(/smaller.*finish_reason=length/);
});

it.each([
  ['', 'Empty response'],
  ['{bad', 'Invalid JSON']
])('diagnoses %s in retries and final errors', async (content, problem) => {
  const request = mockProvider().mockImplementation(async () => completionResponse(content));
  const response = await draftRecipe(input);
  const details = `finish_reason=stop, content length=${content.length}, snippet=${JSON.stringify(content)}`;
  expect(JSON.parse(String(request.mock.calls[1]?.[1].body)).messages.at(-1).content).toContain(details);
  expect(response.structuredContent).toMatchObject({
    error: { attempts: 3, message: expect.stringContaining(problem) }
  });
  expect(response.structuredContent).toMatchObject({ error: { message: expect.stringContaining(details) } });
});
