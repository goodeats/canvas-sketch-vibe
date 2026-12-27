import { afterEach, expect, it, vi } from 'vitest';
import { classifyTicket, triageTicket } from './triage-ticket.js';
import fixtures from './triage-tickets.json' with { type: 'json' };

const ticket = { title: 'Improve sorting', acceptanceCriteria: 'Stable ordering' };
const env = {
  TRIAGE_LLM_ENABLED: 'true',
  TRIAGE_MODEL: 'test',
  HF_TOKEN: 'mock',
  TRIAGE_MAX_USD_PER_MILLION: '0.4'
};
afterEach(() => {
  vi.unstubAllGlobals();
});
it.each(fixtures)('routes $title to $expected', ({ expected, ...input }) => {
  expect(classifyTicket(input).lane).toBe(expected);
});
it.each([
  '.github/workflows/a.yml',
  'fly.toml',
  'fly.staging.toml',
  'package.json',
  'AGENTS.md',
  'auth',
  'security',
  'secrets',
  'deploy'
])('escalates %s', (description) => {
  expect(classifyTicket({ ...ticket, description }).lane).toBe('needs-human');
});
it('skips disabled, decisive and over-budget requests', async () => {
  const request = vi.fn();
  vi.stubGlobal('fetch', request);
  for (const flag of ['false', undefined])
    expect((await triageTicket(ticket, { ...env, TRIAGE_LLM_ENABLED: flag })).estimatedCostUsd).toBe(0);
  await triageTicket({ title: 'Missing criteria' }, env);
  await triageTicket({ ...ticket, title: 'Deploy' }, env);
  await triageTicket(ticket, { ...env, TRIAGE_MAX_USD_PER_MILLION: '100' });
  await triageTicket({ ...ticket, description: 'x'.repeat(3000) }, env);
  expect(request).not.toHaveBeenCalled();
});
it.each(['', 'http://127.0.0.1:11434/v1'])(
  'uses strict bounded inference with local override "%s"',
  async (local) => {
    const request = vi
      .fn()
      .mockResolvedValue(
        Response.json({ choices: [{ message: { content: '{"lane":"builder:deepseek"}' } }] })
      );
    vi.stubGlobal('fetch', request);
    const output = await triageTicket(ticket, { ...env, LOCAL_TRIAGE_BASE_URL: local });
    expect(output.lane).toBe('builder:deepseek');
    expect(output.estimatedCostUsd).toBeLessThanOrEqual(0.001);
    expect(output.estimatedCostUsd > 0).toBe(!local);
    const [url, init] = request.mock.calls[0];
    expect(url).toBe(`${local || 'https://router.huggingface.co/v1'}/chat/completions`);
    expect(init.headers.Authorization).toBe(local ? undefined : 'Bearer mock');
    expect(JSON.parse(init.body)).toMatchObject({
      model: local ? 'test' : 'test:cheapest',
      max_tokens: 32,
      response_format: { type: 'json_schema', json_schema: { strict: true } }
    });
  }
);
it.each(['bad', '{"lane":"reject"}', '{"lane":"builder:local","extra":1}'])(
  'falls back on %s',
  async (content) => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ choices: [{ message: { content } }] })));
    expect(await triageTicket(ticket, env)).toMatchObject({
      ...classifyTicket(ticket),
      estimatedCostUsd: expect.any(Number)
    });
  }
);
