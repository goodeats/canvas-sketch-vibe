import { describe, expect, it } from 'vitest';
import { formatSuiteSummary } from './ci-suite-summary.js';

describe('formatSuiteSummary', () => {
  it('counts failures and links directly to the failing step', () => {
    expect(
      formatSuiteSummary([
        { name: 'Lint', status: 'passed', durationMs: 850 },
        { name: 'Unit', status: 'failed', durationMs: 65000, step: { runId: 123, jobId: 456, number: 7 } },
        { name: 'Build', status: 'skipped' }
      ])
    ).toBe(`## CI suites

Failed suites: 1

| Suite | Status | Duration | Actions |
| --- | --- | ---: | --- |
| Lint | passed | 850 ms | — |
| Unit | failed | 1m 5s | [View step](https://github.com/goodeats/canvas-sketch-vibe/actions/runs/123/job/456#step:7:1) |
| Build | skipped | — | — |`);
  });

  it.each([
    [0, '0 ms'],
    [1999, '1s'],
    [60000, '1m 0s'],
    [-1, '—'],
    [NaN, '—'],
    [Infinity, '—']
  ] as const)('renders %s ms', (durationMs, expected) => {
    expect(formatSuiteSummary([{ durationMs }])).toContain(`| unknown | ${expected} | — |`);
  });

  it('keeps markup in one literal cell and ignores extra fields', () => {
    const suite = { name: ' A|B\r\n[x](url)<>&*', output: 'private diagnostic' };
    const summary = formatSuiteSummary([suite]);
    expect(summary).toContain('| A&#124;B &#91;x&#93;&#40;url&#41;&#60;&#62;&#38;&#42; |');
    expect(summary).not.toContain(suite.output);
  });

  it('handles absent results and incomplete rows', () => {
    expect(formatSuiteSummary()).toContain('No suite results available.');
    expect(formatSuiteSummary([{}])).toContain('| Unnamed suite | unknown | — | — |');
  });

  it.each([
    [0, 1, 1],
    [1, -1, 1],
    [1, 1, 1.5],
    [1, 1, Number.MAX_SAFE_INTEGER + 1]
  ])('omits invalid step links (%s, %s, %s)', (runId, jobId, number) => {
    expect(formatSuiteSummary([{ step: { runId, jobId, number } }])).not.toContain('https://');
  });
});
