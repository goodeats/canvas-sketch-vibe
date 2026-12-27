import { Command } from 'commander';
import { afterEach, expect, it, vi } from 'vitest';
import { registerDraftCommands } from '../src/cli/draft.js';
import { readJson } from '../src/cli/helpers.js';
import { validateRecipe } from '../src/index.js';

const file = 'fixtures/recipes/v1/green-field.json';
const draft = ['draft', '--prompt', 'green', '--width', '640', '--height', '480'];
function run(args: string[], result: object) {
  const program = new Command();
  registerDraftCommands(program);
  vi.stubGlobal(
    'fetch',
    vi.fn(
      async () =>
        new Response(`data: ${JSON.stringify({ jsonrpc: '2.0', id: 1, result })}\n\n`, {
          headers: { 'content-type': 'text/event-stream' }
        })
    )
  );
  return program.parseAsync(args, { from: 'user' });
}
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});
it('sends hosted draft and tweak arguments and separates warnings from recipe JSON', async () => {
  vi.stubEnv('CSV_SERVER_URL', 'https://example.org');
  vi.stubEnv('CSV_MCP_TOKEN', 'test');
  const log = vi.spyOn(console, 'log').mockImplementation(() => {});
  const err = vi.spyOn(console, 'error').mockImplementation(() => {});
  const { recipe } = validateRecipe(readJson(file));
  for (const [args, name, input] of [
    [
      [...draft, '--reference-roll', 'r', '--palette', '#abcdef'],
      'draft_recipe',
      { prompt: 'green', width: 640, height: 480, referenceRollId: 'r', palette: ['#abcdef'] }
    ],
    [['tweak', '--instruction', 'blue', '--roll', 'r'], 'tweak_recipe', { instruction: 'blue', rollId: 'r' }],
    [['tweak', '--instruction', 'blue', '--recipe', file], 'tweak_recipe', { instruction: 'blue', recipe }]
  ] as const) {
    log.mockClear();
    await run([...args], { structuredContent: { recipe, warnings: ['warning'] } });
    const [url, options] = vi.mocked(fetch).mock.calls[0] ?? [];
    expect(String(url)).toBe('https://example.org/mcp');
    expect(options).toMatchObject({ method: 'POST', headers: { authorization: 'Bearer test' } });
    expect(JSON.parse(String(options?.body))).toMatchObject({
      method: 'tools/call',
      params: { name, arguments: input }
    });
    expect(JSON.parse(String(log.mock.calls[0]?.[0]))).toEqual(recipe);
    expect(err).toHaveBeenCalledWith('["warning"]');
  }
});
it.each(['CSV_SERVER_URL', 'CSV_MCP_TOKEN'])('fails before fetch without %s', async (key) => {
  vi.stubEnv('CSV_SERVER_URL', 'https://example.org');
  vi.stubEnv('CSV_MCP_TOKEN', 'test');
  vi.stubEnv(key, undefined);
  await expect(run(draft, {})).rejects.toThrow(key);
  expect(fetch).not.toHaveBeenCalled();
});
it('preserves structured tool errors', async () => {
  vi.stubEnv('CSV_SERVER_URL', 'https://example.org');
  vi.stubEnv('CSV_MCP_TOKEN', 'test');
  const error = { code: 'rate_limited', message: 'Retry later', attempts: 1 };
  await expect(run(draft, { isError: true, structuredContent: { error } })).rejects.toThrow(
    JSON.stringify({ error })
  );
});
