#!/usr/bin/env node
/**
 * Bounded DeepSeek Flash (OpenCode) merge-conflict resolution for agent-build and
 * the `resolve-conflicts` label workflow. Keeps infra/lockfile conflicts human-only.
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { stripVTControlCharacters } from 'node:util';
import { isLockfilePath } from './pr-guard.js';

/** Keep in sync with agent-loop.ts */
export const OPENCODE_MODEL = 'deepseek/deepseek-flash';

function stripAnsi(text: string): string {
  return stripVTControlCharacters(String(text ?? ''));
}

function extractFailureExcerpt(log: string, maxChars = 4000): string {
  const limit = Math.max(0, Number(maxChars) || 0);
  const text = stripAnsi(log).replace(/\r\n/g, '\n');
  if (!text.trim() || limit === 0) return '';
  if (text.length <= limit) return text.trimEnd();
  return text.slice(-limit);
}

async function parseOpenCodeCost(jsonl: string): Promise<number> {
  const { parseOpenCodeJsonl } = await import('./agent-loop.js');
  return parseOpenCodeJsonl(jsonl).estimatedUsd;
}

export const DEFAULT_CONFLICT_MAX_ITERATIONS = 2;
export const DEFAULT_CONFLICT_MAX_USD = 0.1;

/** Basename lockfiles and paths that must never be auto-resolved. */
export function isMergeConflictRefusedPath(filePath: string): boolean {
  const normalized = String(filePath ?? '')
    .trim()
    .replace(/^\.\//, '');
  if (!normalized) return false;
  if (isLockfilePath(normalized)) return true;
  const base = normalized.slice(normalized.lastIndexOf('/') + 1);
  if (base === 'package.json') return true;
  if (base === 'Dockerfile' || base === 'fly.toml') return true;
  if (normalized.startsWith('.github/workflows/')) return true;
  return false;
}

/**
 * @param {string[]} conflictedFiles
 */
export function findRefusedConflictPaths(conflictedFiles: string[]): string[] {
  const refused: string[] = [];
  for (const filePath of conflictedFiles) {
    if (isMergeConflictRefusedPath(filePath)) refused.push(filePath);
  }
  return refused.sort();
}

/**
 * @param {{
 *   iteration: number,
 *   maxIterations: number,
 *   conflictedFiles: string[],
 *   priorFailure?: string
 * }} input
 */
export function buildConflictResolutionPrompt(input: {
  iteration: number;
  maxIterations: number;
  conflictedFiles: string[];
  priorFailure?: string;
}) {
  const files = input.conflictedFiles.map((f) => `- \`${f}\``).join('\n');
  const prior = String(input.priorFailure ?? '').trim();
  const feedback = prior
    ? `\n\n## Previous attempt failed\n\n\`\`\`\n${extractFailureExcerpt(prior, 8000)}\n\`\`\`\n`
    : '';
  return `You are resolving a git merge of \`origin/dev\` into a feature branch (attempt ${input.iteration} of ${input.maxIterations}).

## Conflicted files

${files}

## Rules

1. Remove all conflict markers (\`<<<<<<<\`, \`=======\`, \`>>>>>>>\`) and produce a coherent merged file.
2. Honor **both** the intent of the PR branch and the incoming \`dev\` changes.
3. Do **not** edit lockfiles (\`package-lock.json\`, \`pnpm-lock.yaml\`, \`yarn.lock\`), \`package.json\`, \`Dockerfile\`, \`fly.toml\`, or anything under \`.github/workflows/\`.
4. Make the smallest change that resolves conflicts. Do not refactor unrelated code.
5. Do not commit, push, or run npm. The harness verifies and commits.
${feedback}`;
}

/**
 * OpenCode CLI argv (mirrors agent-loop).
 *
 * @param {string} prompt
 */
export function buildOpencodeRunArgs(prompt: string) {
  return [
    'run',
    '--standalone',
    '--auto',
    '--archived',
    '--format',
    'json',
    '--model',
    OPENCODE_MODEL,
    prompt
  ];
}

type GitRun = (
  cmd: string,
  args: string[],
  opts?: { cwd?: string }
) => { status: number; stdout: string; stderr: string };

/**
 * @param {GitRun} runGit
 * @param {string} repoRoot
 */
export function listUnmergedConflictFiles(runGit: GitRun, repoRoot: string): string[] {
  const diff = runGit('git', ['diff', '--name-only', '--diff-filter=U'], { cwd: repoRoot });
  if (diff.status !== 0) return [];
  return diff.stdout
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
}

/**
 * @param {GitRun} runGit
 * @param {string} repoRoot
 */
export function mergeHasRemainingMarkers(runGit: GitRun, repoRoot: string): boolean {
  const unmerged = listUnmergedConflictFiles(runGit, repoRoot);
  if (unmerged.length > 0) return true;
  const check = runGit('git', ['diff', '--check'], { cwd: repoRoot });
  if (check.status !== 0) return true;
  const grep = runGit('git', ['grep', '-l', '^<<<<<<<'], { cwd: repoRoot });
  if (grep.status === 0 && grep.stdout.trim()) return true;
  return false;
}

/**
 * Fetch and merge origin/dev. On conflict leaves the index in conflict state (no abort).
 *
 * @param {{
 *   repoRoot: string,
 *   baseBranch?: string,
 *   runGit: GitRun
 * }}
 */
export function startMergeOriginDev(opts: { repoRoot: string; baseBranch?: string; runGit: GitRun }) {
  const { repoRoot, runGit } = opts;
  const baseBranch = String(opts.baseBranch || 'dev').trim() || 'dev';
  const remoteRef = `origin/${baseBranch}`;

  const fetch = runGit('git', ['fetch', 'origin', baseBranch], { cwd: repoRoot });
  if (fetch.status !== 0) {
    const output = `${fetch.stdout}\n${fetch.stderr}`.trim();
    return {
      ok: false,
      conflict: false,
      alreadyUpToDate: false,
      refusedPaths: [] as string[],
      conflictedFiles: [] as string[],
      reason: `git fetch origin ${baseBranch} failed: ${output || 'unknown error'}`,
      output
    };
  }

  const tip = runGit('git', ['rev-parse', remoteRef], { cwd: repoRoot });
  const base = runGit('git', ['merge-base', 'HEAD', remoteRef], { cwd: repoRoot });
  if (
    tip.status === 0 &&
    base.status === 0 &&
    tip.stdout.trim() &&
    tip.stdout.trim() === base.stdout.trim()
  ) {
    return {
      ok: true,
      conflict: false,
      alreadyUpToDate: true,
      refusedPaths: [] as string[],
      conflictedFiles: [] as string[],
      reason: `already up to date with ${remoteRef}`,
      output: ''
    };
  }

  const merge = runGit('git', ['merge', '--no-edit', remoteRef], { cwd: repoRoot });
  const output = `${merge.stdout}\n${merge.stderr}`.trim();
  if (merge.status === 0) {
    return {
      ok: true,
      conflict: false,
      alreadyUpToDate: false,
      refusedPaths: [] as string[],
      conflictedFiles: [] as string[],
      reason: `merged ${remoteRef} into the PR branch`,
      output
    };
  }

  const conflict = /CONFLICT|Automatic merge failed|fix conflicts/i.test(output);
  if (!conflict) {
    runGit('git', ['merge', '--abort'], { cwd: repoRoot });
    return {
      ok: false,
      conflict: false,
      alreadyUpToDate: false,
      refusedPaths: [] as string[],
      conflictedFiles: [] as string[],
      reason: `git merge ${remoteRef} failed: ${output || 'unknown error'}`,
      output
    };
  }

  const conflictedFiles = listUnmergedConflictFiles(runGit, repoRoot);
  const refusedPaths = findRefusedConflictPaths(conflictedFiles);
  return {
    ok: false,
    conflict: true,
    alreadyUpToDate: false,
    refusedPaths,
    conflictedFiles,
    reason:
      refusedPaths.length > 0
        ? `merge conflict in protected paths: ${refusedPaths.join(', ')}`
        : `merge conflict while merging ${remoteRef} into the PR branch`,
    output
  };
}

/**
 * @param {{
 *   conflictedFiles: string[],
 *   refusedPaths?: string[],
 *   stopReason: string,
 *   mergeOutput?: string,
 *   verifyOutput?: string,
 *   estimatedUsd?: number,
 *   iterations?: number
 * }} input
 */
export function buildConflictResolverFailureComment(input: {
  conflictedFiles: string[];
  refusedPaths?: string[];
  stopReason: string;
  mergeOutput?: string;
  verifyOutput?: string;
  estimatedUsd?: number;
  iterations?: number;
}) {
  const refused = (input.refusedPaths ?? []).filter(Boolean);
  const files = input.conflictedFiles.map((f) => `- \`${f}\``).join('\n') || '- (unknown)';
  const mergeSnippet = String(input.mergeOutput ?? '')
    .trim()
    .slice(-2000);
  const verifySnippet = String(input.verifyOutput ?? '')
    .trim()
    .slice(-2000);
  const header = refused.length
    ? '## merge conflict resolver: refused (protected paths)'
    : '## merge conflict resolver: could not resolve';
  return [
    header,
    '',
    refused.length
      ? `Automated resolution was **refused** because these conflicted paths need a human: ${refused.map((p) => `\`${p}\``).join(', ')}.`
      : 'Automated resolution did not finish cleanly.',
    '',
    `**Summary:** ${input.stopReason}`,
    input.iterations != null ? `- Model iterations: ${input.iterations}` : null,
    input.estimatedUsd != null ? `- Estimated USD: $${input.estimatedUsd.toFixed(4)}` : null
  ]
    .filter((line) => line != null)
    .join('\n')
    .concat(
      '\n\n',
      '**Conflicted files:**\n',
      files,
      '\n\n',
      '<details><summary>Merge output</summary>\n\n',
      '```\n',
      mergeSnippet || '(none)',
      '\n```\n\n</details>\n',
      verifySnippet
        ? `\n<details><summary>Verify/build output</summary>\n\n\`\`\`\n${verifySnippet}\n\`\`\`\n\n</details>\n`
        : ''
    );
}

type OpencodeRun = (
  cmd: string,
  args: string[],
  opts?: { cwd?: string; env?: NodeJS.ProcessEnv }
) => { status: number; stdout: string; stderr: string };

type VerifyRun = () => { status: number; stdout: string; stderr: string };

/**
 * @param {{
 *   repoRoot: string,
 *   runGit: GitRun,
 *   runOpencode?: OpencodeRun,
 *   runVerifyAndBuild?: VerifyRun,
 *   maxIterations?: number,
 *   maxUsd?: number,
 *   dryRun?: boolean
 * }} opts
 */
export async function resolveMergeConflictsBounded(opts: {
  repoRoot: string;
  runGit: GitRun;
  runOpencode?: OpencodeRun;
  runVerifyAndBuild?: VerifyRun;
  maxIterations?: number;
  maxUsd?: number;
  dryRun?: boolean;
}) {
  const repoRoot = opts.repoRoot;
  const runGit = opts.runGit;
  const runOpencode = opts.runOpencode;
  const runVerifyAndBuild = opts.runVerifyAndBuild;
  const maxIterations = Number(opts.maxIterations ?? DEFAULT_CONFLICT_MAX_ITERATIONS);
  const maxUsd = Number(opts.maxUsd ?? DEFAULT_CONFLICT_MAX_USD);
  const dryRun = Boolean(opts.dryRun);

  const started = startMergeOriginDev({ repoRoot, baseBranch: 'dev', runGit });
  if (started.ok) {
    return {
      ok: true,
      alreadyUpToDate: started.alreadyUpToDate,
      conflict: false,
      resolvedByModel: false,
      reason: started.reason,
      output: started.output,
      estimatedUsd: 0,
      iterations: 0,
      conflictedFiles: [] as string[],
      refusedPaths: [] as string[],
      verifyOutput: ''
    };
  }

  if (!started.conflict) {
    return {
      ok: false,
      alreadyUpToDate: false,
      conflict: false,
      resolvedByModel: false,
      reason: started.reason,
      output: started.output,
      estimatedUsd: 0,
      iterations: 0,
      conflictedFiles: started.conflictedFiles,
      refusedPaths: started.refusedPaths,
      verifyOutput: ''
    };
  }

  if (started.refusedPaths.length > 0) {
    runGit('git', ['merge', '--abort'], { cwd: repoRoot });
    return {
      ok: false,
      alreadyUpToDate: false,
      conflict: true,
      resolvedByModel: false,
      reason: started.reason,
      output: started.output,
      estimatedUsd: 0,
      iterations: 0,
      conflictedFiles: started.conflictedFiles,
      refusedPaths: started.refusedPaths,
      verifyOutput: ''
    };
  }

  let conflictedFiles = started.conflictedFiles;
  let estimatedUsd = 0;
  let iterations = 0;
  let lastVerifyOutput = '';
  let lastFailure = '';
  let stopReason = started.reason;

  if (dryRun || !runOpencode) {
    runGit('git', ['merge', '--abort'], { cwd: repoRoot });
    return {
      ok: false,
      alreadyUpToDate: false,
      conflict: true,
      resolvedByModel: false,
      reason: dryRun ? 'dry-run: skipped conflict resolution' : 'OpenCode runner missing',
      output: started.output,
      estimatedUsd,
      iterations,
      conflictedFiles,
      refusedPaths: [],
      verifyOutput: lastVerifyOutput
    };
  }

  for (let i = 1; i <= maxIterations; i++) {
    if (estimatedUsd >= maxUsd) {
      stopReason = `hit estimated USD cap ($${maxUsd}) before iteration ${i}`;
      break;
    }
    if (i > 1) {
      runGit('git', ['merge', '--abort'], { cwd: repoRoot });
      const again = startMergeOriginDev({ repoRoot, baseBranch: 'dev', runGit });
      if (again.ok) {
        return {
          ok: true,
          alreadyUpToDate: again.alreadyUpToDate,
          conflict: false,
          resolvedByModel: false,
          reason: again.reason,
          output: again.output,
          estimatedUsd,
          iterations: i - 1,
          conflictedFiles: started.conflictedFiles,
          refusedPaths: [],
          verifyOutput: lastVerifyOutput
        };
      }
      if (!again.conflict || again.refusedPaths.length > 0) {
        stopReason = again.reason;
        break;
      }
      conflictedFiles = again.conflictedFiles;
    }
    iterations = i;
    const prompt = buildConflictResolutionPrompt({
      iteration: i,
      maxIterations,
      conflictedFiles,
      priorFailure: lastFailure
    });
    const oc = runOpencode('opencode', buildOpencodeRunArgs(prompt), {
      cwd: repoRoot,
      env: process.env
    });
    const stepUsd = await parseOpenCodeCost(`${oc.stdout}\n${oc.stderr}`);
    estimatedUsd = Math.round((estimatedUsd + stepUsd) * 1e6) / 1e6;

    runGit('git', ['add', '-A'], { cwd: repoRoot });
    conflictedFiles = listUnmergedConflictFiles(runGit, repoRoot);

    if (mergeHasRemainingMarkers(runGit, repoRoot)) {
      lastFailure = 'Conflict markers or unmerged paths remain after the model pass.';
      stopReason = lastFailure;
      if (estimatedUsd >= maxUsd) {
        stopReason = `hit estimated USD cap ($${maxUsd}) with unresolved conflicts`;
      }
      continue;
    }

    const commit = runGit('git', ['commit', '--no-edit'], { cwd: repoRoot });
    if (commit.status !== 0) {
      lastFailure = `${commit.stdout}\n${commit.stderr}`.trim() || 'git commit --no-edit failed';
      stopReason = lastFailure;
      continue;
    }

    if (runVerifyAndBuild) {
      const checks = runVerifyAndBuild();
      lastVerifyOutput = `${checks.stdout}\n${checks.stderr}`;
      if (checks.status !== 0) {
        lastFailure = lastVerifyOutput;
        stopReason = 'npm run verify and/or npm run build failed after conflict resolution';
        runGit('git', ['reset', '--hard', 'HEAD~1'], { cwd: repoRoot });
        continue;
      }
    }

    return {
      ok: true,
      alreadyUpToDate: false,
      conflict: true,
      resolvedByModel: true,
      reason: 'merge conflicts resolved and checks passed',
      output: started.output,
      estimatedUsd,
      iterations,
      conflictedFiles: started.conflictedFiles,
      refusedPaths: [],
      verifyOutput: lastVerifyOutput
    };
  }

  runGit('git', ['merge', '--abort'], { cwd: repoRoot });
  if (iterations >= maxIterations && !stopReason.includes('USD cap')) {
    stopReason = `exhausted ${maxIterations} conflict-resolution iteration(s): ${stopReason}`;
  }

  return {
    ok: false,
    alreadyUpToDate: false,
    conflict: true,
    resolvedByModel: false,
    reason: stopReason,
    output: started.output,
    estimatedUsd,
    iterations,
    conflictedFiles: started.conflictedFiles,
    refusedPaths: [],
    verifyOutput: lastVerifyOutput
  };
}

/**
 * Post failure comment on PR (conflict resolver or legacy merge-dev message).
 *
 * @param {{
 *   repoRoot: string,
 *   prUrl: string,
 *   runGh: (args: string[], opts?: { cwd?: string }) => { status: number },
 *   failure: Awaited<ReturnType<typeof resolveMergeConflictsBounded>>
 *   baseBranch?: string
 * }} input
 */
export function postMergeConflictFailureComment(input: {
  repoRoot: string;
  prUrl: string;
  runGh: (args: string[], opts?: { cwd?: string }) => { status: number };
  failure: {
    conflictedFiles: string[];
    refusedPaths: string[];
    reason: string;
    output: string;
    verifyOutput?: string;
    estimatedUsd?: number;
    iterations?: number;
    resolvedByModel?: boolean;
  };
  baseBranch?: string;
}) {
  const baseBranch = String(input.baseBranch || 'dev').trim() || 'dev';
  const useResolverComment =
    input.failure.refusedPaths.length > 0 ||
    (input.failure.iterations != null && input.failure.iterations > 0) ||
    Boolean(input.failure.verifyOutput?.trim());
  const body = useResolverComment
    ? buildConflictResolverFailureComment({
        conflictedFiles: input.failure.conflictedFiles,
        refusedPaths: input.failure.refusedPaths,
        stopReason: input.failure.reason,
        mergeOutput: input.failure.output,
        verifyOutput: input.failure.verifyOutput,
        estimatedUsd: input.failure.estimatedUsd,
        iterations: input.failure.iterations
      })
    : [
        '## agent-build: could not merge latest `dev`',
        '',
        `Automerge was **not** applied because merging \`origin/${baseBranch}\` into this branch failed.`,
        '',
        input.failure.reason,
        '',
        '<details><summary>Merge output</summary>',
        '',
        '```',
        String(input.failure.output || '')
          .trim()
          .slice(-4000) || '(no merge output)',
        '```',
        '',
        '</details>',
        ''
      ].join('\n');
  const commentPath = resolve(input.repoRoot, '.git', 'agent-merge-conflict-comment.md');
  mkdirSync(dirname(commentPath), { recursive: true });
  writeFileSync(commentPath, body);
  input.runGh(['pr', 'comment', input.prUrl, '--body-file', commentPath], {
    cwd: input.repoRoot
  });
}
