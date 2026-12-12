#!/usr/bin/env node
// Decide whether Deploy can skip npm verify+build because CI (or an earlier
// Deploy) already passed for this tree. Prints `reused=true|false` and a reason.
//
// Fail open: any API/git problem → reused=false so verify still runs.
//
//   GITHUB_SHA=… GH_REPO=… GH_TOKEN=… [GITHUB_RUN_ID=…] tsx scripts/deploy-reuse-verify.ts
//
// Reuse when:
// 1. This SHA already has a successful check run named "verify + build" from
//    another workflow run (workflow_dispatch re-deploy, re-run after fly fail), or
// 2. An associated PR head has the same git tree and a successful "verify + build"
//    (squash/merge onto dev/main: new SHA, same tree as the green PR head).

import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

export const VERIFY_CHECK_NAME = 'verify + build';

/**
 * @param {{ name?: string, status?: string, conclusion?: string | null, html_url?: string, check_suite?: { id?: number }, id?: number }[]} checkRuns
 * @param {{ excludeRunId?: string | null }} [opts]
 * @returns {{ ok: boolean, detail: string }}
 */
export function findSuccessfulVerify(checkRuns, opts: { excludeRunId?: string | null } = {}) {
  if (!Array.isArray(checkRuns)) return { ok: false, detail: 'no check runs' };
  const exclude = opts.excludeRunId ? String(opts.excludeRunId) : null;
  for (const run of checkRuns) {
    if (!run || run.name !== VERIFY_CHECK_NAME) continue;
    if (String(run.status || '').toLowerCase() !== 'completed') continue;
    if (String(run.conclusion || '').toLowerCase() !== 'success') continue;
    // Prefer excluding the current Actions run when the check carries suite metadata.
    // Check runs do not always expose workflow_run_id; excluding by suite id is best-effort.
    if (exclude && run.check_suite && String(run.check_suite.id) === exclude) continue;
    return { ok: true, detail: run.html_url || `check-run ${run.id ?? 'ok'}` };
  }
  return { ok: false, detail: 'no successful verify + build' };
}

/**
 * @param {{
 *   commitSha: string,
 *   commitTree: string,
 *   checkRunsForCommit: unknown[],
 *   pulls: { number?: number, head?: { sha?: string }, html_url?: string }[],
 *   headTrees: Record<string, string>,
 *   checkRunsByHead: Record<string, unknown[]>,
 *   excludeRunId?: string | null
 * }} input
 * @returns {{ reused: boolean, reason: string }}
 */
export function decideReuse(input) {
  const sameSha = findSuccessfulVerify(input.checkRunsForCommit, {
    excludeRunId: input.excludeRunId
  });
  if (sameSha.ok) {
    return {
      reused: true,
      reason: `this SHA already has a green ${VERIFY_CHECK_NAME} (${sameSha.detail})`
    };
  }

  const pulls = Array.isArray(input.pulls) ? input.pulls : [];
  for (const pull of pulls) {
    const headSha = pull?.head?.sha;
    if (!headSha || typeof headSha !== 'string') continue;
    const headTree = input.headTrees[headSha];
    if (!headTree || headTree !== input.commitTree) {
      continue;
    }
    const headChecks = findSuccessfulVerify(input.checkRunsByHead[headSha] || [], {});
    if (headChecks.ok) {
      return {
        reused: true,
        reason: `PR #${pull.number ?? '?'} head ${headSha.slice(0, 7)} shares this tree and has a green ${VERIFY_CHECK_NAME} (${headChecks.detail})`
      };
    }
  }

  return {
    reused: false,
    reason: 'no prior green verify + build for this SHA or a same-tree PR head'
  };
}

/**
 * @param {string} sha
 * @returns {string}
 */
export function gitTreeFor(sha) {
  return execFileSync('git', ['rev-parse', `${sha}^{tree}`], {
    encoding: 'utf8'
  }).trim();
}

/**
 * @param {string} repo
 * @param {string} token
 * @param {string} path
 * @returns {Promise<unknown>}
 */
export async function ghApi(repo, token, path) {
  const response = await fetch(`https://api.github.com/repos/${repo}${path}`, {
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'canvas-sketch-vibe-deploy-reuse-verify'
    }
  });
  if (!response.ok) {
    const body = await response.text();
    throw new Error(`GitHub API ${path} → ${response.status}: ${body.slice(0, 200)}`);
  }
  return response.json();
}

/**
 * @param {{
 *   repo: string,
 *   token: string,
 *   sha: string,
 *   excludeRunId?: string | null,
 *   api?: typeof ghApi,
 *   treeFor?: typeof gitTreeFor
 * }} opts
 */
export async function evaluateReuse(opts) {
  const api = opts.api || ghApi;
  const treeFor = opts.treeFor || gitTreeFor;
  try {
    const commitTree = treeFor(opts.sha);
    const checkRunsPayload = /** @type {{ check_runs?: unknown[] }} */ (
      await api(opts.repo, opts.token, `/commits/${opts.sha}/check-runs?per_page=100`)
    );
    const pulls = /** @type {unknown[]} */ (await api(opts.repo, opts.token, `/commits/${opts.sha}/pulls`));

    /** @type {Record<string, string>} */
    const headTrees = {};
    /** @type {Record<string, unknown[]>} */
    const checkRunsByHead = {};

    for (const pull of pulls) {
      const headSha =
        pull && typeof pull === 'object' && pull !== null && 'head' in pull
          ? /** @type {{ head?: { sha?: string } }} */ (pull).head?.sha
          : undefined;
      if (!headSha || headSha === opts.sha) continue;
      try {
        headTrees[headSha] = treeFor(headSha);
      } catch {
        // Head may be deleted after squash; try fetching via API commit.
        try {
          const commit = /** @type {{ commit?: { tree?: { sha?: string } } }} */ (
            await api(opts.repo, opts.token, `/commits/${headSha}`)
          );
          const tree = commit.commit?.tree?.sha;
          if (typeof tree === 'string') headTrees[headSha] = tree;
        } catch {
          continue;
        }
      }
      if (headTrees[headSha] !== commitTree) continue;
      const headPayload = /** @type {{ check_runs?: unknown[] }} */ (
        await api(opts.repo, opts.token, `/commits/${headSha}/check-runs?per_page=100`)
      );
      checkRunsByHead[headSha] = headPayload.check_runs || [];
    }

    return decideReuse({
      commitSha: opts.sha,
      commitTree,
      checkRunsForCommit: checkRunsPayload.check_runs || [],
      pulls: /** @type {{ number?: number, head?: { sha?: string } }[]} */ (pulls),
      headTrees,
      checkRunsByHead,
      excludeRunId: opts.excludeRunId
    });
  } catch (error) {
    return {
      reused: false,
      reason: `could not decide reuse (${error instanceof Error ? error.message : error}); running verify`
    };
  }
}

async function main() {
  const repo = process.env.GH_REPO || process.env.GITHUB_REPOSITORY;
  const token = process.env.GH_TOKEN || process.env.GITHUB_TOKEN;
  const sha = process.env.GITHUB_SHA;
  const excludeRunId = process.env.GITHUB_RUN_ID || null;
  if (!repo || !token || !sha) {
    process.stdout.write(
      'reused=false\nreason=missing GH_REPO/GITHUB_REPOSITORY, GH_TOKEN/GITHUB_TOKEN, or GITHUB_SHA\n'
    );
    return;
  }
  const result = await evaluateReuse({ repo, token, sha, excludeRunId });
  process.stdout.write(`reused=${result.reused ? 'true' : 'false'}\nreason=${result.reason}\n`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(`::warning::deploy-reuse-verify failed: ${error instanceof Error ? error.message : error}`);
    process.stdout.write('reused=false\nreason=unexpected error; running verify\n');
  });
}
