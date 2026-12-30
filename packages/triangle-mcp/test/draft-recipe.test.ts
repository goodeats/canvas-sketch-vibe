import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseRecipe } from '@canvas-sketch-vibe/triangle-core';
import { listPresets } from '@canvas-sketch-vibe/triangle-core/presets';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { openAppStore } from '../../../server/persistence/index.js';
import { setServerCaptureForTests } from '../../../server/posthog.js';
import { draftRecipe, tweakRecipe } from '../src/tools/draft-recipe.js';

beforeEach(({ onTestFinished }) => {
  const dir = mkdtempSync(join(tmpdir(), 'draft-'));
  onTestFinished(() => rmSync(dir, { recursive: true, force: true }));
  vi.stubEnv('ART_DB_PATH', join(dir, 'art.sqlite'));
});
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

it('routes HF with session affinity, counts failed calls and releases quota after 24 hours', async ({
  onTestFinished
}) => {
  const dir = mkdtempSync(join(tmpdir(), 'hf-'));
  onTestFinished(() => rmSync(dir, { recursive: true, force: true }));
  vi.stubEnv('ART_DB_PATH', join(dir, 'art.sqlite'));
  vi.stubEnv('HF_TOKEN', 'hf-test');
  vi.stubEnv('HF_ROUTING_ENABLED', 'false');
  vi.stubEnv('HF_DAILY_REQUEST_CAP', '1');
  vi.stubEnv('HF_MAX_TOKENS', '512');
  vi.stubEnv('HF_MODEL', 'org/model:fastest');
  const request = mockProvider(recipe, recipe, recipe, recipe);
  const draft = () => draftRecipe(input, undefined, undefined, { sessionId: 'batch-1' });
  await draft();
  vi.stubEnv('HF_ROUTING_ENABLED', 'true');
  request.mockResolvedValueOnce(new Response(null, { status: 503 }));
  expect((await draft()).structuredContent).toMatchObject({ recipe });
  await draft();
  const now = vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 86400001);
  onTestFinished(() => now.mockRestore());
  await draft();
  const direct = 'https://api.deepseek.com/chat/completions';
  const hf = 'https://router.huggingface.co/v1/chat/completions';
  expect(request.mock.calls.map(([url]) => url)).toEqual([direct, hf, direct, direct, hf]);
  const options = request.mock.calls[1]?.[1];
  expect(options?.headers).toMatchObject({ Authorization: 'Bearer hf-test', 'X-HF-Session-Id': 'batch-1' });
  expect(JSON.parse(String(options?.body))).toMatchObject({ model: 'org/model:fastest', max_tokens: 512 });
  expect(request.mock.calls[2]?.[1].headers).toEqual({
    Authorization: 'Bearer test',
    'Content-Type': 'application/json'
  });
});

it('uses direct DeepSeek without an HF token and reports an exhausted HF-only budget', async () => {
  const request = mockProvider(recipe);
  vi.stubEnv('HF_ROUTING_ENABLED', 'true');
  vi.stubEnv('HF_TOKEN', '');
  expect((await draftRecipe(input)).structuredContent).toMatchObject({ recipe });
  expect(request.mock.calls[0]?.[0]).toBe('https://api.deepseek.com/chat/completions');
  vi.stubEnv('HF_TOKEN', 'hf-test');
  vi.stubEnv('HF_DAILY_REQUEST_CAP', '0');
  vi.stubEnv('DEEPSEEK_API_KEY', '');
  expect((await draftRecipe(input)).structuredContent).toMatchObject({ error: { code: 'rate_limited' } });
  expect(request).toHaveBeenCalledTimes(1);
});

it('shares slots across drafts and tweaks and counts failed requests for 24 hours', async ({
  onTestFinished
}) => {
  vi.stubEnv('DEEPSEEK_CONCURRENCY_CAP', '1');
  vi.stubEnv('DEEPSEEK_DAILY_REQUEST_CAP', '2');
  const request = mockProvider(recipe, recipe).mockRejectedValueOnce(new Error('offline'));
  const first = draftRecipe(input);
  expect((await tweakRecipe({ recipe, instruction }, openAppStore)).structuredContent).toMatchObject({
    error: { code: 'rate_limited', message: expect.stringContaining('concurrency') }
  });
  await first;
  expect((await draftRecipe(input)).structuredContent).toMatchObject({ recipe });
  expect((await draftRecipe(input)).structuredContent).toMatchObject({
    error: { code: 'rate_limited', message: expect.stringContaining('daily') }
  });
  expect(request).toHaveBeenCalledTimes(2);
  const now = vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 86400001);
  onTestFinished(() => now.mockRestore());
  expect((await draftRecipe(input)).structuredContent).toMatchObject({ recipe });
});

it('records only safe completion metadata once across a demo fallback', async ({ onTestFinished }) => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  const capture = vi.fn();
  setServerCaptureForTests(capture);
  onTestFinished(() => {
    log.mockRestore();
    setServerCaptureForTests(undefined);
  });
  mockProvider()
    .mockRejectedValueOnce(new Error('private error'))
    .mockResolvedValueOnce(
      Response.json({
        choices: [{ message: { content: JSON.stringify(recipe) } }],
        usage: { prompt_tokens: 100, completion_tokens: 50, extra: 'private data' }
      })
    );
  vi.stubEnv('HF_TOKEN', 'private token');
  vi.stubEnv('HF_ROUTING_ENABLED', 'false');
  vi.stubEnv('DEEPSEEK_MODEL', 'example');
  vi.stubEnv('DEEPSEEK_INPUT_USD_PER_MILLION', '1');
  vi.stubEnv('DEEPSEEK_OUTPUT_USD_PER_MILLION', '2');
  await draftRecipe(input, recipe, undefined, { ownerDemo: true, sessionId: 'private id' });
  const properties = {
    tool: 'draft_recipe',
    provider: 'deepseek',
    model: 'example',
    attempts: 2,
    status: 200,
    latency_ms: expect.any(Number),
    fallback_reason: 'hf_error',
    demo_override: true,
    prompt_tokens: 100,
    completion_tokens: 50,
    estimated_usd: 0.0002
  };
  expect(capture.mock.calls).toEqual([
    [{ event: 'inference_call', distinctId: 'inference-router', properties }]
  ]);
  expect(log).toHaveBeenCalledTimes(1);
  expect(JSON.parse(String(log.mock.calls[0]?.[0]))).toEqual({ event: 'inference_call', ...properties });
});
