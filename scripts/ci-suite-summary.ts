import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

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

// These names must match the workflow. Never copy arbitrary API fields or step outputs to Markdown.
const suites = [
  'Dependencies',
  'Structure',
  'Lint',
  'Typecheck',
  'Unit',
  'Core',
  'MCP',
  'Build',
  'Install Chromium',
  'Run Storybook regression checks'
];

type Job = {
  id: number;
  steps: { name: string; number: number; started_at?: string; completed_at?: string }[];
};

export function workflowSummary(runId: number, outcomes: string, metadata: string, suite = '') {
  let job: Job | undefined;
  try {
    const data = JSON.parse(metadata);
    if (Array.isArray(data?.steps)) job = data;
  } catch {
    // The API may be unavailable or still publishing the job. Runner outcomes are authoritative.
  }
  const results = outcomes.trim().split(/\s+/);
  const lane = ['app', 'core', 'mcp'].includes(suite) ? suite : '';
  return formatSuiteSummary(
    suites
      .map((name, index): SuiteResult => {
        const outcome = results[index];
        const status =
          outcome === 'success'
            ? 'passed'
            : outcome === 'failure'
              ? 'failed'
              : outcome === 'skipped'
                ? 'skipped'
                : undefined;
        const row = job?.steps.find((step) => step?.name === name);
        if (!row || status === 'skipped') return { name, status };
        return {
          name,
          status,
          durationMs: Date.parse(row.completed_at ?? '') - Date.parse(row.started_at ?? ''),
          step: { runId, jobId: job.id, number: row.number }
        };
      })
      .filter(
        ({ name }) =>
          !lane ||
          name === 'Dependencies' ||
          (name === 'Core' || name === 'MCP' ? name.toLowerCase() : 'app') === lane
      )
  ).replace('## CI suites', lane ? `## CI suites — ${lane}` : '## CI suites');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(
    workflowSummary(
      Number(process.env.GITHUB_RUN_ID),
      process.env.SUITE_OUTCOMES ?? '',
      readFileSync(0, 'utf8'),
      process.env.CI_SUITE
    )
  );
}
