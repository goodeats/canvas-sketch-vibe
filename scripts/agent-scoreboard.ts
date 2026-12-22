/**
 * Agent-bench scoreboard schema + JSONL helpers (PAT-142).
 *
 * Columns are stable so later eval-bench runs can compare against a pinned baseline.
 * Extra fields are allowed; required keys must always be present.
 */

export const SCOREBOARD_STATUSES = Object.freeze(['pass', 'fail', 'escalate', 'skipped'] as const);
export type ScoreboardStatus = (typeof SCOREBOARD_STATUSES)[number];

/** Required columns from PAT-142 (plus skipped for total-USD / monthly guardrails). */
export const SCOREBOARD_COLUMNS = Object.freeze([
  'run_id',
  'time',
  'git_sha',
  'ticket_id',
  'first_try_ci_pass',
  'iterations',
  'input_tokens',
  'output_tokens',
  'usd',
  'duration_ms',
  'lines_changed',
  'coverage_delta',
  'regression_count',
  'status'
] as const);

export type ScoreboardColumn = (typeof SCOREBOARD_COLUMNS)[number];

export type ScoreboardRow = {
  run_id: string;
  time: string;
  git_sha: string | null;
  ticket_id: string;
  first_try_ci_pass: boolean | null;
  iterations: number | null;
  input_tokens: number | null;
  output_tokens: number | null;
  usd: number | null;
  duration_ms: number | null;
  lines_changed: number | null;
  coverage_delta: number | null;
  regression_count: number | null;
  status: ScoreboardStatus | 'placeholder';
  /** Extra metadata — never used as a required column. */
  note?: string | null;
  model?: string | null;
  is_placeholder?: boolean;
  is_baseline?: boolean;
  oracle?: boolean;
  stop_reason?: string | null;
};

export const DEFAULT_REPRO_TOLERANCE = Object.freeze({
  ticketDelta: 1,
  usdRelative: 0.15
});

/**
 * @param {Partial<ScoreboardRow> & Pick<ScoreboardRow, 'run_id' | 'ticket_id' | 'status'>} input
 */
export function makeScoreboardRow(
  input: Partial<ScoreboardRow> & Pick<ScoreboardRow, 'run_id' | 'ticket_id' | 'status'>
): ScoreboardRow {
  return {
    run_id: String(input.run_id),
    time: input.time ?? new Date().toISOString(),
    git_sha: input.git_sha ?? null,
    ticket_id: String(input.ticket_id),
    first_try_ci_pass: input.first_try_ci_pass ?? null,
    iterations: input.iterations ?? null,
    input_tokens: input.input_tokens ?? null,
    output_tokens: input.output_tokens ?? null,
    usd: input.usd ?? null,
    duration_ms: input.duration_ms ?? null,
    lines_changed: input.lines_changed ?? null,
    coverage_delta: input.coverage_delta ?? null,
    regression_count: input.regression_count ?? null,
    status: input.status,
    note: input.note ?? null,
    model: input.model ?? null,
    is_placeholder: input.is_placeholder ?? false,
    is_baseline: input.is_baseline ?? false,
    oracle: input.oracle ?? false,
    stop_reason: input.stop_reason ?? null
  };
}

/**
 * Placeholder baseline row — metrics stay null until Pat runs the paid bench.
 */
export function makePlaceholderBaselineRow(ticketId: string): ScoreboardRow {
  return makeScoreboardRow({
    run_id: 'baseline-pending',
    time: 'PENDING',
    git_sha: null,
    ticket_id: ticketId,
    status: 'placeholder',
    is_placeholder: true,
    is_baseline: true,
    note: 'PLACEHOLDER — run `npm run agent-bench -- --write-baseline` with DEEPSEEK_API_KEY (or Actions → Eval bench → write-baseline) to pin real DeepSeek Flash numbers to a git sha. Do not invent metrics.'
  });
}

/**
 * @param {string} text
 * @returns {ScoreboardRow[]}
 */
export function parseScoreboardJsonl(text: string): ScoreboardRow[] {
  const rows: ScoreboardRow[] = [];
  for (const line of String(text ?? '').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    let parsed: unknown;
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      throw new Error(`invalid scoreboard JSONL line: ${trimmed.slice(0, 120)}`);
    }
    if (!parsed || typeof parsed !== 'object') {
      throw new Error('scoreboard row must be a JSON object');
    }
    const row = parsed as Record<string, unknown>;
    for (const col of SCOREBOARD_COLUMNS) {
      if (!(col in row)) {
        throw new Error(`scoreboard row missing required column "${col}"`);
      }
    }
    rows.push(row as ScoreboardRow);
  }
  return rows;
}

/**
 * @param {ScoreboardRow[]} rows
 */
export function formatScoreboardJsonl(rows: ScoreboardRow[]): string {
  return `${rows.map((row) => JSON.stringify(row)).join('\n')}${rows.length ? '\n' : ''}`;
}

/**
 * @param {ScoreboardRow} row
 */
export function scoreboardRowToTsvFields(row: ScoreboardRow): string[] {
  return SCOREBOARD_COLUMNS.map((col) => {
    const value = row[col];
    if (value == null) return '';
    if (typeof value === 'boolean') return value ? 'true' : 'false';
    return String(value);
  });
}

/**
 * @param {ScoreboardRow[]} rows
 */
export function formatScoreboardTsv(rows: ScoreboardRow[]): string {
  const header = SCOREBOARD_COLUMNS.join('\t');
  const body = rows.map((row) => scoreboardRowToTsvFields(row).join('\t'));
  return `${[header, ...body].join('\n')}\n`;
}

/**
 * Sum USD for rows whose `time` falls in the same UTC calendar month as `now`.
 * Placeholder / null USD rows count as 0.
 *
 * @param {ScoreboardRow[]} rows
 * @param {Date} [now]
 */
export function sumUsdForUtcMonth(rows: ScoreboardRow[], now = new Date()): number {
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth();
  let total = 0;
  for (const row of rows) {
    if (!row.time || row.time === 'PENDING' || row.is_placeholder) continue;
    const t = Date.parse(row.time);
    if (!Number.isFinite(t)) continue;
    const d = new Date(t);
    if (d.getUTCFullYear() !== year || d.getUTCMonth() !== month) continue;
    total += Number(row.usd) || 0;
  }
  return Math.round(total * 1e6) / 1e6;
}

export type BenchSummary = {
  run_id: string;
  git_sha: string | null;
  ticket_count: number;
  pass_count: number;
  fail_count: number;
  escalate_count: number;
  skipped_count: number;
  first_try_pass_count: number;
  total_iterations: number;
  total_usd: number;
  total_duration_ms: number;
  total_lines_changed: number;
  total_regressions: number;
  within_ticket_tolerance: boolean | null;
  within_usd_tolerance: boolean | null;
  baseline_run_id: string | null;
  notes: string[];
};

/**
 * Compare a fresh bench run against a baseline set (same ticket ids).
 *
 * @param {ScoreboardRow[]} runRows
 * @param {ScoreboardRow[]} baselineRows
 * @param {{ ticketDelta?: number, usdRelative?: number }} [tolerance]
 */
export function summarizeBenchRun(
  runRows: ScoreboardRow[],
  baselineRows: ScoreboardRow[] = [],
  tolerance: { ticketDelta?: number; usdRelative?: number } = DEFAULT_REPRO_TOLERANCE
): BenchSummary {
  const ticketDelta = tolerance.ticketDelta ?? DEFAULT_REPRO_TOLERANCE.ticketDelta;
  const usdRelative = tolerance.usdRelative ?? DEFAULT_REPRO_TOLERANCE.usdRelative;
  const notes: string[] = [];

  const scored = runRows.filter((r) => r.status !== 'placeholder');
  const pass_count = scored.filter((r) => r.status === 'pass').length;
  const fail_count = scored.filter((r) => r.status === 'fail').length;
  const escalate_count = scored.filter((r) => r.status === 'escalate').length;
  const skipped_count = scored.filter((r) => r.status === 'skipped').length;
  const first_try_pass_count = scored.filter((r) => r.first_try_ci_pass === true).length;
  const total_iterations = scored.reduce((n, r) => n + (Number(r.iterations) || 0), 0);
  const total_usd = Math.round(scored.reduce((n, r) => n + (Number(r.usd) || 0), 0) * 1e6) / 1e6;
  const total_duration_ms = scored.reduce((n, r) => n + (Number(r.duration_ms) || 0), 0);
  const total_lines_changed = scored.reduce((n, r) => n + (Number(r.lines_changed) || 0), 0);
  const total_regressions = scored.reduce((n, r) => n + (Number(r.regression_count) || 0), 0);

  const baselineReal = baselineRows.filter((r) => !r.is_placeholder && r.status !== 'placeholder');
  let within_ticket_tolerance: boolean | null = null;
  let within_usd_tolerance: boolean | null = null;
  let baseline_run_id: string | null = null;

  if (baselineReal.length === 0) {
    notes.push(
      'No pinned baseline yet — placeholders only. Run with --write-baseline after a paid DeepSeek Flash bench.'
    );
  } else {
    baseline_run_id = baselineReal[0]?.run_id ?? null;
    const baselinePass = baselineReal.filter((r) => r.status === 'pass').length;
    const passDelta = Math.abs(pass_count - baselinePass);
    within_ticket_tolerance = passDelta <= ticketDelta;
    if (!within_ticket_tolerance) {
      notes.push(
        `Pass count delta ${passDelta} exceeds tolerance ±${ticketDelta} (run=${pass_count}, baseline=${baselinePass}).`
      );
    }
    const baselineUsd = baselineReal.reduce((n, r) => n + (Number(r.usd) || 0), 0);
    if (baselineUsd <= 0) {
      within_usd_tolerance = total_usd === 0 ? true : null;
      notes.push('Baseline USD is 0; relative USD tolerance not applied.');
    } else {
      const rel = Math.abs(total_usd - baselineUsd) / baselineUsd;
      within_usd_tolerance = rel <= usdRelative;
      if (!within_usd_tolerance) {
        notes.push(
          `USD relative delta ${(rel * 100).toFixed(1)}% exceeds ±${(usdRelative * 100).toFixed(0)}% (run=$${total_usd}, baseline=$${baselineUsd}).`
        );
      }
    }
  }

  return {
    run_id: scored[0]?.run_id ?? 'unknown',
    git_sha: scored[0]?.git_sha ?? null,
    ticket_count: scored.length,
    pass_count,
    fail_count,
    escalate_count,
    skipped_count,
    first_try_pass_count,
    total_iterations,
    total_usd,
    total_duration_ms,
    total_lines_changed,
    total_regressions,
    within_ticket_tolerance,
    within_usd_tolerance,
    baseline_run_id,
    notes
  };
}

/**
 * @param {BenchSummary} summary
 */
export function formatBenchSummaryMarkdown(summary: BenchSummary): string {
  const lines = [
    '## agent-bench summary',
    '',
    `- **Run id:** ${summary.run_id}`,
    `- **Git sha:** ${summary.git_sha ?? '(none)'}`,
    `- **Tickets:** ${summary.ticket_count}`,
    `- **Pass / fail / escalate / skipped:** ${summary.pass_count} / ${summary.fail_count} / ${summary.escalate_count} / ${summary.skipped_count}`,
    `- **First-try CI pass:** ${summary.first_try_pass_count}`,
    `- **Iterations:** ${summary.total_iterations}`,
    `- **Estimated USD:** $${Number(summary.total_usd).toFixed(4)}`,
    `- **Duration ms:** ${summary.total_duration_ms}`,
    `- **Lines changed:** ${summary.total_lines_changed}`,
    `- **Regressions:** ${summary.total_regressions}`,
    `- **Baseline run:** ${summary.baseline_run_id ?? '(none)'}`,
    `- **Within ticket tolerance (±1):** ${summary.within_ticket_tolerance == null ? 'n/a' : summary.within_ticket_tolerance}`,
    `- **Within USD tolerance (±15%):** ${summary.within_usd_tolerance == null ? 'n/a' : summary.within_usd_tolerance}`
  ];
  if (summary.notes.length) {
    lines.push('', '### Notes', ...summary.notes.map((n) => `- ${n}`));
  }
  return `${lines.join('\n')}\n`;
}

/**
 * Count added+deleted lines from `git diff --numstat` output.
 * @param {string} numstat
 */
export function linesChangedFromNumstat(numstat: string): number {
  let total = 0;
  for (const line of String(numstat ?? '').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const [added, deleted] = trimmed.split(/\s+/);
    const a = added === '-' ? 0 : Number(added);
    const d = deleted === '-' ? 0 : Number(deleted);
    if (Number.isFinite(a)) total += a;
    if (Number.isFinite(d)) total += d;
  }
  return total;
}

/**
 * Map an agent-loop result string onto a scoreboard status.
 * @param {string} result
 */
export function statusFromLoopResult(result: string): ScoreboardStatus {
  switch (String(result ?? '')) {
    case 'success':
      return 'pass';
    case 'escalate':
    case 'escalated':
      return 'escalate';
    case 'capped':
    case 'failed':
    case 'error':
      return 'fail';
    default:
      return 'fail';
  }
}
