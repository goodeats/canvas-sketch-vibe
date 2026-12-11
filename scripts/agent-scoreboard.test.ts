import { describe, expect, it } from 'vitest';
import {
  DEFAULT_REPRO_TOLERANCE,
  formatBenchSummaryMarkdown,
  formatScoreboardJsonl,
  formatScoreboardTsv,
  linesChangedFromNumstat,
  makePlaceholderBaselineRow,
  makeScoreboardRow,
  parseScoreboardJsonl,
  SCOREBOARD_COLUMNS,
  statusFromLoopResult,
  summarizeBenchRun,
  sumUsdForUtcMonth
} from './agent-scoreboard.js';

describe('scoreboard schema', () => {
  it('includes every PAT-142 required column', () => {
    expect([...SCOREBOARD_COLUMNS]).toEqual([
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
    ]);
  });

  it('round-trips JSONL and rejects missing columns', () => {
    const row = makeScoreboardRow({
      run_id: 'r1',
      ticket_id: 'BENCH-01',
      status: 'pass',
      git_sha: 'abc',
      first_try_ci_pass: true,
      iterations: 1,
      input_tokens: 10,
      output_tokens: 5,
      usd: 0.01,
      duration_ms: 100,
      lines_changed: 2,
      coverage_delta: null,
      regression_count: 0
    });
    const text = formatScoreboardJsonl([row]);
    expect(parseScoreboardJsonl(text)).toEqual([row]);
    expect(() => parseScoreboardJsonl('{"run_id":"x"}\n')).toThrow(/missing required column/);
  });

  it('formats a TSV header matching the required columns', () => {
    const row = makePlaceholderBaselineRow('BENCH-02');
    const tsv = formatScoreboardTsv([row]);
    expect(tsv.split('\n')[0]).toBe(SCOREBOARD_COLUMNS.join('\t'));
    expect(tsv).toContain('BENCH-02');
  });
});

describe('summarizeBenchRun', () => {
  it('applies ±1 ticket and ±15% USD tolerance against a baseline', () => {
    const baseline = [
      makeScoreboardRow({
        run_id: 'base',
        ticket_id: 'BENCH-01',
        status: 'pass',
        usd: 0.4,
        iterations: 1,
        first_try_ci_pass: true,
        is_placeholder: false
      }),
      makeScoreboardRow({
        run_id: 'base',
        ticket_id: 'BENCH-02',
        status: 'pass',
        usd: 0.4,
        iterations: 2,
        first_try_ci_pass: false,
        is_placeholder: false
      })
    ];
    const run = [
      makeScoreboardRow({
        run_id: 'next',
        ticket_id: 'BENCH-01',
        status: 'pass',
        usd: 0.42,
        iterations: 1,
        first_try_ci_pass: true
      }),
      makeScoreboardRow({
        run_id: 'next',
        ticket_id: 'BENCH-02',
        status: 'fail',
        usd: 0.4,
        iterations: 8,
        first_try_ci_pass: false
      })
    ];
    const summary = summarizeBenchRun(run, baseline, DEFAULT_REPRO_TOLERANCE);
    expect(summary.pass_count).toBe(1);
    expect(summary.within_ticket_tolerance).toBe(true); // |1-2| <= 1
    expect(summary.within_usd_tolerance).toBe(true);
    expect(formatBenchSummaryMarkdown(summary)).toContain('agent-bench summary');
  });

  it('notes when only placeholders exist', () => {
    const summary = summarizeBenchRun(
      [makeScoreboardRow({ run_id: 'r', ticket_id: 'BENCH-01', status: 'pass', usd: 0.1 })],
      [makePlaceholderBaselineRow('BENCH-01')]
    );
    expect(summary.within_ticket_tolerance).toBeNull();
    expect(summary.notes[0]).toMatch(/No pinned baseline/);
  });
});

describe('sumUsdForUtcMonth', () => {
  it('sums only the current UTC month and ignores placeholders', () => {
    const now = new Date('2026-12-11T12:00:00.000Z');
    const rows = [
      makeScoreboardRow({
        run_id: 'a',
        ticket_id: 'BENCH-01',
        status: 'pass',
        time: '2026-12-01T00:00:00.000Z',
        usd: 1.5
      }),
      makeScoreboardRow({
        run_id: 'b',
        ticket_id: 'BENCH-02',
        status: 'pass',
        time: '2026-11-30T23:00:00.000Z',
        usd: 9
      }),
      makePlaceholderBaselineRow('BENCH-03')
    ];
    expect(sumUsdForUtcMonth(rows, now)).toBe(1.5);
  });
});

describe('helpers', () => {
  it('parses numstat line totals', () => {
    expect(linesChangedFromNumstat('3\t1\tfoo.ts\n-\t-\tbin.png\n')).toBe(4);
  });

  it('maps loop results to scoreboard statuses', () => {
    expect(statusFromLoopResult('success')).toBe('pass');
    expect(statusFromLoopResult('escalate')).toBe('escalate');
    expect(statusFromLoopResult('capped')).toBe('fail');
  });
});
