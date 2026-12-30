import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { formatSuiteSummary, workflowSummary } from './ci-suite-summary.js';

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

describe('workflowSummary', () => {
  const workflow = readFileSync(new URL('../.github/workflows/ci.yml', import.meta.url), 'utf8');
  it('keeps CI in sync with the local verify command and maps each outcome to its step', () => {
    const { scripts } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
    const commands = [...workflow.matchAll(/^ {8}run: (npm run .+)$/gm)].map((match) => match[1]);
    expect(commands).toEqual([...scripts.verify.split(' && '), 'npm run build']);
    // Suite-matrix step ids only (changes-job docs/reuse and Storybook select stay out).
    const names = [...workflow.matchAll(/- name: (.+)\n {8}id: (\w+)/g)].filter(
      (m) => !['docs', 'reuse', 'stories'].includes(m[2])
    );
    const ids = [...workflow.matchAll(/steps\.(\w+)\.outcome/g)].map((m) => m[1]);
    expect(ids).toEqual(names.map((m) => m[2]));
    const lines = workflowSummary(1, ids.map(() => 'skipped').join(' '), '')
      .split('\n')
      .slice(6);
    expect(lines).toEqual(names.map((m) => `| ${m[1]} | skipped | — | — |`));
  });
  it('reports failure even when the API lags and never includes log content', () => {
    const summary = workflowSummary(
      123,
      'success success failure skipped',
      JSON.stringify({
        id: 456,
        steps: [
          {
            number: 8,
            name: 'Lint',
            started_at: '2026-12-23T01:00:00Z',
            completed_at: '2026-12-23T01:01:08Z',
            output: 'private log',
            conclusion: null
          },
          { name: 'private log' }
        ]
      })
    );
    expect(summary).toContain(
      '| Lint | failed | 1m 8s | [View step](https://github.com/goodeats/canvas-sketch-vibe/actions/runs/123/job/456#step:8:1)'
    );
    expect(summary).toContain('| Typecheck | skipped | — | — |');
    expect(summary).not.toContain('private log');
  });
  it('keeps runner outcomes when metadata is unavailable', () => {
    const result = workflowSummary(1, 'success failure', 'unavailable');
    expect(result).toContain('| Dependencies | passed | — | — |');
    expect(result).toContain('| Structure | failed | — | — |');
  });
});

describe('parallel verification', () => {
  const workflow = readFileSync(new URL('../.github/workflows/ci.yml', import.meta.url), 'utf8');
  it('runs the required gate even for skipped and failed dependencies', () => {
    expect(workflow).toContain('needs: [changes, suites]\n    if: always()');
    expect(workflow).toContain('fail-fast: false');
    expect(workflow).toContain('suite: [app, core, mcp]');
    const gate = workflow.split('      - name: Check verification results')[1].split('run: |')[1];
    for (const CHANGES of ['success', 'cancelled', 'failure', 'skipped']) {
      for (const DOCS_ONLY of ['true', 'false', '']) {
        for (const REUSE_VERIFY of ['true', 'false', '']) {
          for (const SUITES of ['success', 'failure', 'skipped', 'cancelled']) {
            const { status, error } = spawnSync('bash', ['-c', gate], {
              env: { CHANGES, DOCS_ONLY, REUSE_VERIFY, SUITES }
            });
            expect(error).toBeUndefined();
            const skipSuites = DOCS_ONLY === 'true' || REUSE_VERIFY === 'true';
            expect(status === 0).toBe(
              CHANGES === 'success' && SUITES === (skipSuites ? 'skipped' : 'success')
            );
          }
        }
      }
    }
  });
  it('reports only the selected suites on each runner', () => {
    for (const lane of ['core', 'mcp', 'app']) {
      const result = workflowSummary(
        1,
        'success success success success success failure success success skipped skipped',
        '',
        lane
      );
      expect(result).toContain('| Dependencies | passed');
      expect(result.includes('| Core | failed')).toBe(lane === 'core');
      expect(result.includes('| MCP | passed')).toBe(lane === 'mcp');
      expect(result.includes('| Build | passed')).toBe(lane === 'app');
    }
  });
});
