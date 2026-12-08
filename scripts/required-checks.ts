import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

// Decide whether the four merge gates passed. The automerge job is not one of them.
// Skipped and neutral count as not passed for these four only. Other checks are ignored.
// Duplicate check runs (cancel-in-progress) keep the most recent non-cancelled twin.
//
//   tsx scripts/required-checks.ts < checks.json
//   tsx scripts/required-checks.ts --check-runs runs.json --status status.json
// Prints `pass`, `wait\t<names>`, or `blocked\t<reasons>` on stdout.
//
// `--check-runs` is the REST list-check-runs payload and `--status` is the REST
// combined commit status. `gh pr checks` is not used: it reads GraphQL
// statusCheckRollup, which the workflow GITHUB_TOKEN cannot read.

export const REQUIRED_CHECK_NAMES = [
  'verify + build',
  'branch flow',
  'pr-guard',
  'GitGuardian Security Checks'
];

const PENDING_STATES = new Set([
  'PENDING',
  'QUEUED',
  'IN_PROGRESS',
  'WAITING',
  'REQUESTED',
  'STALE',
  'EXPECTED'
]);

/**
 * @param {{ name?: string, state?: string, bucket?: string }[]} checks
 * @returns {{ status: 'pass' | 'wait' | 'blocked', detail: string }}
 */
export function classifyRequiredChecks(checks) {
  const byName = new Map();
  for (const check of checks) {
    if (check && typeof check.name === 'string') byName.set(check.name, check);
  }
  const waiting = [];
  const blocked = [];
  for (const name of REQUIRED_CHECK_NAMES) {
    const check = byName.get(name);
    if (!check) {
      waiting.push(name);
      continue;
    }
    const state = String(check.state ?? '').toUpperCase();
    if (state === 'SUCCESS') continue;
    if (!state && check.bucket === 'pass') continue;
    if (PENDING_STATES.has(state) || (!state && check.bucket === 'pending')) {
      waiting.push(name);
      continue;
    }
    blocked.push(`${name} is ${state || check.bucket || 'unknown'}`);
  }
  if (blocked.length > 0) return { status: 'blocked', detail: blocked.join(', ') };
  if (waiting.length > 0) return { status: 'wait', detail: waiting.join(', ') };
  return { status: 'pass', detail: '' };
}

/**
 * Recency key for a check run. Higher is newer. Prefer completed_at, then
 * started_at, then numeric id (GitHub check-run ids increase over time).
 *
 * @param {{ id?: number, completed_at?: string | null, started_at?: string | null }} run
 * @returns {number}
 */
function runRecency(run) {
  const completed = run.completed_at ? Date.parse(run.completed_at) : Number.NaN;
  if (Number.isFinite(completed)) return completed;
  const started = run.started_at ? Date.parse(run.started_at) : Number.NaN;
  if (Number.isFinite(started)) return started;
  return typeof run.id === 'number' ? run.id : 0;
}

/**
 * When several check runs share a name (cancel-in-progress leaves a cancelled
 * twin), keep the most recent non-cancelled run. Only report cancelled when no
 * other run with that name exists.
 *
 * @param {{ name?: string, status?: string, conclusion?: string | null, id?: number, completed_at?: string | null, started_at?: string | null }[]} runs
 * @returns {{ name?: string, status?: string, conclusion?: string | null, id?: number, completed_at?: string | null, started_at?: string | null }[]}
 */
export function preferNonCancelledRuns(runs) {
  /** @type {Map<string, typeof runs[number]>} */
  const byName = new Map();
  for (const run of runs) {
    if (!run || typeof run.name !== 'string' || run.name.length === 0) continue;
    const existing = byName.get(run.name);
    if (!existing) {
      byName.set(run.name, run);
      continue;
    }
    const runCancelled = String(run.conclusion ?? '').toUpperCase() === 'CANCELLED';
    const existingCancelled = String(existing.conclusion ?? '').toUpperCase() === 'CANCELLED';
    if (existingCancelled && !runCancelled) {
      byName.set(run.name, run);
      continue;
    }
    if (!existingCancelled && runCancelled) continue;
    if (runRecency(run) >= runRecency(existing)) byName.set(run.name, run);
  }
  return [...byName.values()];
}

/**
 * Map REST check runs and commit statuses into the `{name, state, bucket}` shape
 * `classifyRequiredChecks` already understands. A check run wins when a status
 * shares its name. A finished `stale` conclusion is not the pending `STALE` state.
 * Duplicate names prefer the most recent non-cancelled run (cancel-in-progress).
 *
 * @param {{ check_runs?: { name?: string, status?: string, conclusion?: string | null, id?: number, completed_at?: string | null, started_at?: string | null }[] }} checkRunsPayload
 * @param {{ statuses?: { context?: string, state?: string }[] }} statusPayload
 * @returns {{ name: string, state: string, bucket: string }[]}
 */
export function checksFromRest(checkRunsPayload, statusPayload) {
  const runs = checkRunsPayload?.check_runs;
  const statuses = statusPayload?.statuses;
  if (!Array.isArray(runs) || !Array.isArray(statuses)) {
    throw new Error('check-runs and status payloads must include arrays');
  }
  /** @type {{ name: string, state: string, bucket: string }[]} */
  const checks = [];
  const names = new Set();
  for (const run of preferNonCancelledRuns(runs)) {
    if (!run || typeof run.name !== 'string' || run.name.length === 0) continue;
    const conclusion = typeof run.conclusion === 'string' ? run.conclusion.toUpperCase() : '';
    const status = typeof run.status === 'string' ? run.status.toUpperCase() : '';
    const state = conclusion === 'STALE' ? 'STALE_CHECK' : conclusion || status;
    checks.push({
      name: run.name,
      state,
      bucket: conclusion === 'SUCCESS' ? 'pass' : conclusion ? 'fail' : 'pending'
    });
    names.add(run.name);
  }
  for (const status of statuses) {
    if (!status || typeof status.context !== 'string' || status.context.length === 0) continue;
    if (names.has(status.context)) continue;
    const state = String(status.state ?? '').toUpperCase();
    checks.push({
      name: status.context,
      state,
      bucket: state === 'SUCCESS' ? 'pass' : state === 'PENDING' ? 'pending' : 'fail'
    });
    names.add(status.context);
  }
  return checks;
}

function readStdin(): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    process.stdin.on('data', (chunk) => chunks.push(Buffer.from(chunk)));
    process.stdin.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    process.stdin.on('error', reject);
  });
}

function flagValue(flag) {
  const index = process.argv.indexOf(flag);
  if (index === -1) return null;
  const value = process.argv[index + 1];
  if (!value || value.startsWith('--')) throw new Error(`${flag} needs a file path`);
  return value;
}

async function main() {
  const runsPath = flagValue('--check-runs');
  const statusPath = flagValue('--status');
  let checks;
  if (runsPath || statusPath) {
    if (!runsPath || !statusPath) throw new Error('pass both --check-runs and --status');
    checks = checksFromRest(
      JSON.parse(readFileSync(runsPath, 'utf8')),
      JSON.parse(readFileSync(statusPath, 'utf8'))
    );
  } else {
    const text = await readStdin();
    checks = JSON.parse(text);
    if (!Array.isArray(checks)) throw new Error('checks JSON must be an array');
  }
  const result = classifyRequiredChecks(checks);
  process.stdout.write(result.detail ? `${result.status}\t${result.detail}\n` : `${result.status}\n`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(`::error::${error instanceof Error ? error.message : error}`);
    process.exit(1);
  });
}
