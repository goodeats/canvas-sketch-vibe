#!/usr/bin/env node
/**
 * Frozen agent-bench runner (PAT-142 / stage 2).
 *
 * For each ticket in evals/agent-bench/manifest.json:
 *   1. Copy the broken starter over the correct subject
 *   2. Run the Stage 1 Ralph loop (or --oracle restore / --dry-run harness check)
 *   3. Record a scoreboard JSONL row
 *   4. Restore the subject from git
 *
 * Caps: 8 iterations / $2 per ticket, $8 per full bench, $10 / UTC month (standing).
 * No cron, no production deploy, no automerge.
 *
 *   npm run agent-bench -- --dry-run
 *   npm run agent-bench -- --oracle --summary-out /tmp/bench-summary.json
 *   npm run agent-bench -- --write-baseline
 *
 * Env: DEEPSEEK_API_KEY required unless --dry-run / --oracle.
 */

import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MAX_ITERATIONS, MAX_USD, OPENCODE_MODEL, runAgentLoop } from './agent-loop.js';
import {
  formatBenchSummaryMarkdown,
  formatScoreboardJsonl,
  formatScoreboardTsv,
  linesChangedFromNumstat,
  makePlaceholderBaselineRow,
  makeScoreboardRow,
  parseScoreboardJsonl,
  type ScoreboardRow,
  statusFromLoopResult,
  summarizeBenchRun,
  sumUsdForUtcMonth
} from './agent-scoreboard.js';

export const BENCH_ROOT_REL = 'evals/agent-bench';
export const MANIFEST_REL = `${BENCH_ROOT_REL}/manifest.json`;
export const SCOREBOARD_REL = `${BENCH_ROOT_REL}/results/scoreboard.jsonl`;
export const BASELINE_REL = `${BENCH_ROOT_REL}/results/baseline.jsonl`;
export const DEFAULT_MAX_USD_BENCH = 8;
export const DEFAULT_MAX_USD_MONTH = 10;

type BenchTicket = {
  id: string;
  slug: string;
  title: string;
  subject: string;
  broken: string;
  passCommand: string[];
  notes?: string;
  promptPath: string;
  dir: string;
};

type BenchManifest = {
  schemaVersion: number;
  caps?: {
    maxIterationsPerTicket?: number;
    maxUsdPerTicket?: number;
    maxUsdPerBenchRun?: number;
    maxUsdPerMonth?: number;
  };
  reproducibilityTolerance?: { ticketDelta?: number; usdRelative?: number };
  tickets: string[];
};

function run(cmd: string, args: string[], opts: { cwd?: string; env?: NodeJS.ProcessEnv } = {}) {
  const result = spawnSync(cmd, args, {
    encoding: 'utf8',
    maxBuffer: 20 * 1024 * 1024,
    ...opts
  });
  return {
    status: result.status ?? 1,
    stdout: result.stdout ?? '',
    stderr: result.stderr ?? '',
    error: result.error
  };
}

/**
 * @param {string} repoRoot
 */
export function loadBenchManifest(repoRoot: string): { manifest: BenchManifest; tickets: BenchTicket[] } {
  const manifestPath = resolve(repoRoot, MANIFEST_REL);
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as BenchManifest;
  if (!Array.isArray(manifest.tickets) || manifest.tickets.length === 0) {
    throw new Error('agent-bench manifest has no tickets');
  }
  const tickets: BenchTicket[] = manifest.tickets.map((rel) => {
    const ticketPath = resolve(repoRoot, BENCH_ROOT_REL, rel);
    const dir = dirname(ticketPath);
    const raw = JSON.parse(readFileSync(ticketPath, 'utf8')) as Omit<BenchTicket, 'promptPath' | 'dir'>;
    const promptPath = join(dir, 'prompt.md');
    if (!existsSync(promptPath)) throw new Error(`missing prompt.md for ${raw.id}`);
    if (!existsSync(resolve(repoRoot, raw.subject)))
      throw new Error(`missing subject for ${raw.id}: ${raw.subject}`);
    if (!existsSync(resolve(repoRoot, raw.broken)))
      throw new Error(`missing broken starter for ${raw.id}: ${raw.broken}`);
    if (!Array.isArray(raw.passCommand) || raw.passCommand.length === 0) {
      throw new Error(`passCommand required for ${raw.id}`);
    }
    return { ...raw, promptPath, dir };
  });
  return { manifest, tickets };
}

/**
 * @param {string} repoRoot
 * @param {BenchTicket} ticket
 */
export function applyBrokenStarter(repoRoot: string, ticket: BenchTicket) {
  copyFileSync(resolve(repoRoot, ticket.broken), resolve(repoRoot, ticket.subject));
}

/**
 * @param {string} repoRoot
 * @param {BenchTicket} ticket
 * @param {string} [originalText] exact bytes to restore when the agent committed over HEAD
 */
export function restoreSubject(repoRoot: string, ticket: BenchTicket, originalText?: string) {
  const subjectPath = resolve(repoRoot, ticket.subject);
  if (originalText != null) {
    writeFileSync(subjectPath, originalText);
    return;
  }
  const result = run('git', ['checkout', '--', ticket.subject], { cwd: repoRoot });
  if (result.status !== 0) {
    throw new Error(`failed to restore ${ticket.subject}: ${result.stderr || result.stdout}`);
  }
}

/** @deprecated use restoreSubject */
export function restoreSubjectFromGit(repoRoot: string, ticket: BenchTicket) {
  restoreSubject(repoRoot, ticket);
}

/**
 * Line-oriented change count between two file snapshots (small bench subjects).
 * @param {string} before
 * @param {string} after
 */
export function countChangedLines(before: string, after: string): number {
  const left = String(before).split('\n');
  const right = String(after).split('\n');
  const max = Math.max(left.length, right.length);
  let changed = 0;
  for (let i = 0; i < max; i++) {
    if (left[i] !== right[i]) changed += 1;
  }
  return changed;
}

/**
 * @param {string} repoRoot
 * @param {BenchTicket} ticket
 */
export function runPassCommand(repoRoot: string, ticket: BenchTicket) {
  const [cmd, ...args] = ticket.passCommand;
  return run(cmd, args, { cwd: repoRoot });
}

/**
 * Oracle "agent": restore the known-good subject (inverse of the break). Used to
 * prove the harness without spending DeepSeek budget.
 *
 * @param {string} repoRoot
 * @param {BenchTicket} ticket
 */
export function applyOracleFix(repoRoot: string, ticket: BenchTicket, originalText: string) {
  restoreSubject(repoRoot, ticket, originalText);
}

/**
 * @param {string} repoRoot
 */
export function readGitSha(repoRoot: string): string | null {
  const result = run('git', ['rev-parse', 'HEAD'], { cwd: repoRoot });
  if (result.status !== 0) return null;
  return result.stdout.trim() || null;
}

/**
 * @param {string} repoRoot
 * @param {string} subjectRel
 */
export function measureLinesChanged(repoRoot: string, subjectRel: string): number {
  const result = run('git', ['diff', '--numstat', '--', subjectRel], { cwd: repoRoot });
  if (result.status !== 0) return 0;
  return linesChangedFromNumstat(result.stdout);
}

/**
 * @param {string} path
 */
export function readScoreboardFile(path: string): ScoreboardRow[] {
  if (!existsSync(path)) return [];
  const text = readFileSync(path, 'utf8');
  if (!text.trim()) return [];
  return parseScoreboardJsonl(text);
}

/**
 * @param {string} path
 * @param {ScoreboardRow[]} rows
 */
export function writeScoreboardFile(path: string, rows: ScoreboardRow[]) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, formatScoreboardJsonl(rows));
}

/**
 * @param {string} path
 * @param {ScoreboardRow[]} newRows
 */
export function appendScoreboardFile(path: string, newRows: ScoreboardRow[]) {
  const existing = readScoreboardFile(path);
  writeScoreboardFile(path, [...existing, ...newRows]);
}

/**
 * Build placeholder baseline rows for every ticket (no invented metrics).
 * @param {BenchTicket[]} tickets
 */
export function buildPlaceholderBaseline(tickets: BenchTicket[]): ScoreboardRow[] {
  return tickets.map((t) => makePlaceholderBaselineRow(t.id));
}

function parseArgs(argv: string[]) {
  const out: Record<string, string | boolean> = {};
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (!token.startsWith('--')) continue;
    const key = token.slice(2);
    const next = argv[i + 1];
    if (next == null || next.startsWith('--')) {
      out[key] = true;
    } else {
      out[key] = next;
      i++;
    }
  }
  return out;
}

function mapLoopStatus(loopResult: string, passOk: boolean): ScoreboardRow['status'] {
  if (passOk && (loopResult === 'success' || loopResult === 'oracle')) return 'pass';
  return statusFromLoopResult(loopResult === 'oracle' ? 'failed' : loopResult);
}

/**
 * @param {Record<string, string | boolean>} args
 */
export async function runAgentBench(args: Record<string, string | boolean>) {
  const repoRoot = resolve(String(args.cwd || process.cwd()));
  const dryRun = Boolean(args['dry-run']);
  const oracle = Boolean(args.oracle);
  const writeBaseline = Boolean(args['write-baseline']);
  const skipAppend = Boolean(args['skip-append']);
  const ticketFilter = args.ticket ? String(args.ticket) : null;
  const runId =
    args['run-id'] != null && String(args['run-id']).trim() !== ''
      ? String(args['run-id']).trim()
      : process.env.GITHUB_RUN_ID || `local-${Date.now()}`;
  const summaryOut = resolve(String(args['summary-out'] || join(repoRoot, '/tmp/agent-bench-summary.json')));
  const scoreboardOut = resolve(String(args['scoreboard-out'] || join(repoRoot, SCOREBOARD_REL)));
  const baselinePath = resolve(String(args['baseline-file'] || join(repoRoot, BASELINE_REL)));
  const tsvOut = args['tsv-out'] ? resolve(String(args['tsv-out'])) : null;

  const { manifest, tickets: allTickets } = loadBenchManifest(repoRoot);
  const tickets = ticketFilter
    ? allTickets.filter((t) => t.id === ticketFilter || t.slug === ticketFilter)
    : allTickets;
  if (tickets.length === 0) throw new Error(`no tickets matched ${ticketFilter}`);

  const maxIterations = Number(
    args['max-iterations'] || manifest.caps?.maxIterationsPerTicket || MAX_ITERATIONS
  );
  const maxUsdPerTicket = Number(args['max-usd'] || manifest.caps?.maxUsdPerTicket || MAX_USD);
  const maxUsdBench = Number(
    args['max-usd-bench'] || manifest.caps?.maxUsdPerBenchRun || DEFAULT_MAX_USD_BENCH
  );
  const maxUsdMonth = Number(args['max-usd-month'] || manifest.caps?.maxUsdPerMonth || DEFAULT_MAX_USD_MONTH);

  const gitSha = readGitSha(repoRoot);
  const startSha = gitSha;
  const existingScoreboard = readScoreboardFile(scoreboardOut);
  const monthSpend = sumUsdForUtcMonth(existingScoreboard);
  const rows: ScoreboardRow[] = [];
  let benchSpend = 0;
  const startedAll = Date.now();

  /**
   * Drop any commits / dirty files the agent left so the next ticket starts clean.
   * Dry-run/oracle only restore the subject bytes (no model commits).
   */
  const resetTreeToStart = () => {
    if (!startSha || dryRun || oracle) return;
    const reset = run('git', ['reset', '--hard', startSha], { cwd: repoRoot });
    if (reset.status !== 0) {
      throw new Error(`git reset --hard ${startSha} failed: ${reset.stderr || reset.stdout}`);
    }
  };

  if (!dryRun && !oracle && !process.env.DEEPSEEK_API_KEY) {
    throw new Error('DEEPSEEK_API_KEY is not set (use --dry-run or --oracle without a key)');
  }

  if (monthSpend >= maxUsdMonth && !dryRun && !oracle) {
    for (const ticket of tickets) {
      rows.push(
        makeScoreboardRow({
          run_id: runId,
          git_sha: gitSha,
          ticket_id: ticket.id,
          status: 'skipped',
          note: `monthly USD cap reached ($${monthSpend} >= $${maxUsdMonth})`,
          model: OPENCODE_MODEL
        })
      );
    }
  } else {
    for (const ticket of tickets) {
      if (benchSpend >= maxUsdBench) {
        rows.push(
          makeScoreboardRow({
            run_id: runId,
            git_sha: gitSha,
            ticket_id: ticket.id,
            status: 'skipped',
            usd: 0,
            note: `bench USD cap reached ($${benchSpend} >= $${maxUsdBench})`,
            model: OPENCODE_MODEL
          })
        );
        continue;
      }

      const prompt = readFileSync(ticket.promptPath, 'utf8');
      const titleFile = resolve(`/tmp/agent-bench-${ticket.id}-title.txt`);
      const bodyFile = resolve(`/tmp/agent-bench-${ticket.id}-body.md`);
      writeFileSync(titleFile, `${ticket.title}\n`);
      writeFileSync(bodyFile, prompt);

      const subjectPath = resolve(repoRoot, ticket.subject);
      const originalText = readFileSync(subjectPath, 'utf8');
      applyBrokenStarter(repoRoot, ticket);
      const brokenText = readFileSync(subjectPath, 'utf8');
      const brokenCheck = runPassCommand(repoRoot, ticket);
      if (brokenCheck.status === 0) {
        restoreSubject(repoRoot, ticket, originalText);
        throw new Error(`${ticket.id}: broken starter unexpectedly passed its fixture assertion`);
      }

      const ticketStarted = Date.now();
      let loopSummary: {
        result: string;
        iterations: number;
        tokens: { input: number; output: number; reasoning?: number };
        estimatedUsd: number;
        escalateReason?: string | null;
        stopReason?: string | null;
      } | null = null;
      let passOk = false;
      let linesChanged = 0;
      let status: ScoreboardRow['status'] = 'fail';
      let firstTry: boolean | null = null;
      let note: string | null = null;

      try {
        if (dryRun) {
          // Harness-only: confirm break fails, oracle fix passes, then leave restored.
          applyOracleFix(repoRoot, ticket, originalText);
          const fixed = runPassCommand(repoRoot, ticket);
          passOk = fixed.status === 0;
          status = passOk ? 'pass' : 'fail';
          firstTry = passOk;
          loopSummary = {
            result: passOk ? 'success' : 'failed',
            iterations: 0,
            tokens: { input: 0, output: 0 },
            estimatedUsd: 0,
            stopReason: 'dry-run (no model call)'
          };
          note = 'dry-run: break→oracle restore only; no DeepSeek spend';
        } else if (oracle) {
          applyOracleFix(repoRoot, ticket, originalText);
          const fixed = runPassCommand(repoRoot, ticket);
          passOk = fixed.status === 0;
          linesChanged = countChangedLines(brokenText, readFileSync(subjectPath, 'utf8'));
          status = passOk ? 'pass' : 'fail';
          firstTry = passOk;
          loopSummary = {
            result: 'oracle',
            iterations: 1,
            tokens: { input: 0, output: 0 },
            estimatedUsd: 0,
            stopReason: 'oracle restore'
          };
          note = 'oracle: restored known-good subject without a model call';
        } else {
          const remainingBench = Math.max(0, maxUsdBench - benchSpend);
          const remainingMonth = Math.max(0, maxUsdMonth - monthSpend - benchSpend);
          const ticketUsdCap = Math.min(maxUsdPerTicket, remainingBench, remainingMonth);
          const summaryPath = resolve(`/tmp/agent-bench-${ticket.id}-summary.json`);
          try {
            loopSummary = (await runAgentLoop({
              ticket: ticket.id,
              'title-file': titleFile,
              'body-file': bodyFile,
              branch: `agent-bench/${ticket.id}`,
              'run-id': `${runId}-${ticket.id}`,
              'summary-out': summaryPath,
              'skip-pr': true,
              'max-iterations': maxIterations,
              'max-usd': ticketUsdCap,
              // Stage 1 caps committed diff vs origin/dev (default 1000). A bench
              // branch can already exceed that before any model edit.
              'max-diff-lines': args['max-diff-lines'] || 100_000,
              cwd: repoRoot
            })) as typeof loopSummary;
          } catch (err) {
            if (existsSync(summaryPath)) {
              loopSummary = JSON.parse(readFileSync(summaryPath, 'utf8'));
            } else {
              loopSummary = {
                result: 'error',
                iterations: 0,
                tokens: { input: 0, output: 0 },
                estimatedUsd: 0,
                stopReason: err instanceof Error ? err.message : String(err)
              };
            }
          }
          const pass = runPassCommand(repoRoot, ticket);
          passOk = pass.status === 0;
          linesChanged = countChangedLines(brokenText, readFileSync(subjectPath, 'utf8'));
          status = mapLoopStatus(loopSummary?.result ?? 'failed', passOk);
          firstTry = passOk && (loopSummary?.iterations ?? 0) === 1;
          if (!passOk && status === 'pass') status = 'fail';
          note = loopSummary?.escalateReason || loopSummary?.stopReason || null;
        }
      } finally {
        try {
          restoreSubject(repoRoot, ticket, originalText);
          resetTreeToStart();
        } catch (restoreErr) {
          note = `${note ? `${note}; ` : ''}restore failed: ${restoreErr instanceof Error ? restoreErr.message : String(restoreErr)}`;
        }
      }

      const usd = Number(loopSummary?.estimatedUsd) || 0;
      benchSpend = Math.round((benchSpend + usd) * 1e6) / 1e6;
      const duration_ms = Date.now() - ticketStarted;
      const input_tokens = Number(loopSummary?.tokens?.input) || 0;
      const output_tokens =
        (Number(loopSummary?.tokens?.output) || 0) + (Number(loopSummary?.tokens?.reasoning) || 0);

      rows.push(
        makeScoreboardRow({
          run_id: runId,
          time: new Date().toISOString(),
          git_sha: gitSha,
          ticket_id: ticket.id,
          first_try_ci_pass: firstTry,
          iterations: loopSummary?.iterations ?? null,
          input_tokens,
          output_tokens,
          usd,
          duration_ms,
          lines_changed: linesChanged,
          coverage_delta: null,
          regression_count: 0,
          status,
          note,
          model: OPENCODE_MODEL,
          is_baseline: writeBaseline,
          oracle: oracle || dryRun,
          stop_reason: loopSummary?.stopReason ?? null
        })
      );
    }
  }

  const baselineRows = readScoreboardFile(baselinePath);
  const summary = summarizeBenchRun(rows, baselineRows, manifest.reproducibilityTolerance);
  summary.run_id = runId;
  summary.git_sha = gitSha;
  (summary as BenchSummary & { wall_ms?: number }).wall_ms = Date.now() - startedAll;

  mkdirSync(dirname(summaryOut), { recursive: true });
  const summaryPayload = {
    ...summary,
    caps: {
      maxIterationsPerTicket: maxIterations,
      maxUsdPerTicket,
      maxUsdPerBenchRun: maxUsdBench,
      maxUsdPerMonth: maxUsdMonth,
      monthSpendBefore: monthSpend,
      benchSpend
    },
    mode: dryRun ? 'dry-run' : oracle ? 'oracle' : writeBaseline ? 'baseline' : 'eval',
    rows
  };
  writeFileSync(summaryOut, `${JSON.stringify(summaryPayload, null, 2)}\n`);

  const md = formatBenchSummaryMarkdown(summary);
  const githubSummary = process.env.GITHUB_STEP_SUMMARY;
  if (githubSummary) writeFileSync(githubSummary, md, { flag: 'a' });

  if (tsvOut) {
    mkdirSync(dirname(tsvOut), { recursive: true });
    writeFileSync(tsvOut, formatScoreboardTsv(rows));
  }

  if (writeBaseline) {
    if (dryRun || oracle) {
      // Never pin a fake baseline from dry-run/oracle.
      const placeholders = buildPlaceholderBaseline(allTickets);
      writeScoreboardFile(baselinePath, placeholders);
      summaryPayload.notes = [
        ...(summaryPayload.notes ?? []),
        'Refused to pin dry-run/oracle metrics as baseline; wrote PLACEHOLDER rows instead.'
      ];
      writeFileSync(summaryOut, `${JSON.stringify(summaryPayload, null, 2)}\n`);
    } else {
      const baselineRowsOut = rows.map((r) =>
        makeScoreboardRow({
          ...r,
          is_baseline: true,
          is_placeholder: false,
          note: r.note ? `${r.note}; pinned baseline` : 'pinned DeepSeek Flash baseline'
        })
      );
      writeScoreboardFile(baselinePath, baselineRowsOut);
    }
  } else if (!skipAppend) {
    appendScoreboardFile(scoreboardOut, rows);
  }

  return summaryPayload;
}

type BenchSummary = ReturnType<typeof summarizeBenchRun>;

function isMain() {
  const self = fileURLToPath(import.meta.url);
  const invoked = process.argv[1] ? resolve(process.argv[1]) : '';
  return self === invoked;
}

if (isMain()) {
  const args = parseArgs(process.argv.slice(2));
  runAgentBench(args)
    .then((summary) => {
      process.stdout.write(
        `${JSON.stringify({ run_id: summary.run_id, pass_count: summary.pass_count, total_usd: summary.total_usd, mode: summary.mode })}\n`
      );
      const failed = summary.fail_count > 0 || summary.escalate_count > 0;
      // dry-run/oracle success is a harness green; paid eval fails the job on ticket failures
      if (summary.mode === 'eval' && failed) process.exitCode = 1;
    })
    .catch((err) => {
      console.error(err instanceof Error ? err.message : err);
      process.exitCode = 1;
    });
}
