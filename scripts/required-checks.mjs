import { pathToFileURL } from 'node:url';

// Decide whether the four merge gates passed. The automerge job is not one of them:
// `gh pr checks` would otherwise wait on the job that is running this script.
// Skipped and neutral count as not passed for these four only. Other checks are ignored.
//
//   node scripts/required-checks.mjs < checks.json
// Prints `pass`, `wait\t<names>`, or `blocked\t<reasons>` on stdout.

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

function readStdin() {
  return new Promise((resolve, reject) => {
    const chunks = [];
    process.stdin.on('data', (chunk) => chunks.push(chunk));
    process.stdin.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    process.stdin.on('error', reject);
  });
}

async function main() {
  const text = await readStdin();
  const checks = JSON.parse(text);
  if (!Array.isArray(checks)) throw new Error('checks JSON must be an array');
  const result = classifyRequiredChecks(checks);
  process.stdout.write(result.detail ? `${result.status}\t${result.detail}\n` : `${result.status}\n`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(`::error::${error instanceof Error ? error.message : error}`);
    process.exit(1);
  });
}
