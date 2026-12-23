export interface SuiteResult {
  name?: string;
  status?: 'passed' | 'failed' | 'skipped';
  durationMs?: number;
  step?: { runId: number; jobId: number; number: number };
}

function duration(ms?: number): string {
  if (ms === undefined || !Number.isFinite(ms) || ms < 0) return '—';
  if (ms < 1000) return `${ms} ms`;
  const seconds = Math.floor(ms / 1000);
  const minutes = Math.floor(seconds / 60);
  return minutes ? `${minutes}m ${seconds % 60}s` : `${seconds}s`;
}

function stepLink(step: SuiteResult['step']): string {
  if (!step) return '—';
  const { runId, jobId, number } = step;
  if (![runId, jobId, number].every((id) => Number.isSafeInteger(id) && id > 0)) return '—';
  return `[View step](https://github.com/goodeats/canvas-sketch-vibe/actions/runs/${runId}/job/${jobId}#step:${number}:1)`;
}

function suiteName(name?: string): string {
  return (
    name
      ?.trim()
      .replace(/\s+/gu, ' ')
      .replace(/[^\p{L}\p{N} -]/gu, (char) => `&#${char.codePointAt(0)};`) || 'Unnamed suite'
  );
}

export function formatSuiteSummary(suites: readonly SuiteResult[] = []): string {
  if (!suites.length) return '## CI suites\n\nNo suite results available.';
  const failures = suites.filter((suite) => suite.status === 'failed').length;
  return [
    '## CI suites',
    '',
    `Failed suites: ${failures}`,
    '',
    '| Suite | Status | Duration | Actions |',
    '| --- | --- | ---: | --- |',
    ...suites.map(({ name, status, durationMs, step }) => {
      const result = status === 'passed' || status === 'failed' || status === 'skipped' ? status : 'unknown';
      return `| ${suiteName(name)} | ${result} | ${duration(durationMs)} | ${stepLink(step)} |`;
    })
  ].join('\n');
}
