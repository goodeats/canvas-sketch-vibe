import { expect, it } from 'vitest';
import { formatAgentRunSummary } from './agent-run-summary.js';

const metrics = { input_tokens: 123, output_tokens: 45, iterations: 2, usd: 0.01234 };

it('reports recorded usage, paths and individual gate outcomes', () => {
  const summary = formatAgentRunSummary(
    metrics,
    ['src/a.ts'],
    [
      { name: 'verify', status: 'failed' },
      { name: 'build', status: 'skipped' }
    ]
  );
  expect(summary).toContain('Tokens in: 123\n- Tokens out: 45\n- Estimated USD: $0.0123\n- Iterations: 2');
  expect(summary).toContain('Changed files: 1\n- `src/a.ts`');
  expect(summary).toContain('| verify | failed |');
  expect(summary).toContain('| build | skipped |');
});

it.each([null, Number.NaN, Infinity, -1])('keeps unavailable or invalid cost %s unknown', (usd) => {
  expect(formatAgentRunSummary({ ...metrics, usd })).toContain('Estimated USD: unknown');
});

it('distinguishes recorded zeros from missing observations', () => {
  const summary = formatAgentRunSummary(
    { input_tokens: null, output_tokens: 0, usd: 0, iterations: null },
    []
  );
  expect(summary).toContain(
    'Tokens in: unknown\n- Tokens out: 0\n- Estimated USD: $0.0000\n- Iterations: unknown\n- Changed files: 0'
  );
  expect(summary).toContain('No suite results available');
  expect(formatAgentRunSummary(metrics)).toContain('Changed files: unknown');
});

it('contains Markdown and control characters and limits path length and list size', () => {
  const summary = formatAgentRunSummary(metrics, [
    'a`\n## fake\u202e<img>',
    'x'.repeat(500),
    ...Array(18).fill('b'),
    'hidden'
  ]);
  expect(summary).toContain('Changed files: 21\n- `a\\u{60}\\u{a}## fake\\u{202e}<img>`');
  expect(summary).toContain(`${'x'.repeat(160)}…`);
  expect(summary).toContain('… 1 more');
  expect(summary).not.toContain('hidden');
});
