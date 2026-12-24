import type { ScoreboardRow } from './agent-scoreboard.js';
import { formatSuiteSummary, type SuiteResult } from './ci-suite-summary.js';

type RunMetrics = Pick<ScoreboardRow, 'input_tokens' | 'output_tokens' | 'usd' | 'iterations'>;

function count(value: number | null): number | string {
  return value !== null && Number.isSafeInteger(value) && value >= 0 ? value : 'unknown';
}

function displayPath(path: string): string {
  // Bound before escaping. Keep each filename inside one Markdown code span.
  const prefix = path
    .slice(0, 160)
    .replace(/[\p{C}\p{Zl}\p{Zp}`]/gu, (char) => `\\u{${char.codePointAt(0)?.toString(16)}}`);
  return `- \`${prefix || '(empty)'}${path.length > 160 ? '…' : ''}\``;
}

/** Render recorded observations only. Missing paths differ from a known empty diff. */
export function formatAgentRunSummary(
  metrics: RunMetrics,
  changedFiles?: readonly string[],
  gates?: readonly SuiteResult[]
): string {
  const { input_tokens, output_tokens, usd, iterations } = metrics;
  const cost = usd !== null && Number.isFinite(usd) && usd >= 0 ? `$${usd.toFixed(4)}` : 'unknown';
  const paths = changedFiles?.slice(0, 20).map(displayPath) ?? [];
  if (changedFiles && changedFiles.length > paths.length) {
    paths.push(`- … ${changedFiles.length - paths.length} more`);
  }

  return [
    '## Agent run',
    '',
    `- Tokens in: ${count(input_tokens)}`,
    `- Tokens out: ${count(output_tokens)}`,
    `- Estimated USD: ${cost}`,
    `- Iterations: ${count(iterations)}`,
    `- Changed files: ${changedFiles?.length ?? 'unknown'}`,
    ...paths,
    '',
    formatSuiteSummary(gates)
  ].join('\n');
}
