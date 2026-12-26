#!/usr/bin/env node
// Decide whether a CI pull_request can skip full verify+build because the exact
// head SHA already has a completed successful "verify + build" check (the usual
// case for a `dev` → `main` release PR whose tip already passed CI on `dev`).
//
// Fail open: any API/env problem → reused=false so verify still runs.
//
// Self-contained (no local imports): CI runs this with
// `node --experimental-strip-types` before npm ci / tsx exist. Keep the
// check-run rules aligned with findSuccessfulVerify in deploy-reuse-verify.ts
// (parity covered by unit tests).
//
//   BASE_REF=main HEAD_REF=dev GITHUB_SHA=… GH_REPO=… GH_TOKEN=…
//     [GITHUB_RUN_ID=…] node --experimental-strip-types scripts/ci-release-reuse-verify.ts
//
// Prints `reused=true|false` and a reason.

import { pathToFileURL } from 'node:url';

export const VERIFY_CHECK_NAME = 'verify + build';

/**
 * Release PRs are `dev` → `main` only (branch-flow rule).
 *
 * @param {string | null | undefined} baseRef
 * @param {string | null | undefined} headRef
 * @returns {boolean}
 */
export function isDevToMainReleasePr(baseRef, headRef) {
  return baseRef === 'main' && headRef === 'dev';
}

/**
 * Same rules as deploy-reuse-verify.findSuccessfulVerify: exact name, completed,
 * non-empty success conclusion.
 *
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
    if (exclude && run.check_suite && String(run.check_suite.id) === exclude) continue;
    return { ok: true, detail: run.html_url || `check-run ${run.id ?? 'ok'}` };
  }
  return { ok: false, detail: 'no successful verify + build' };
}

/**
 * Pure decision: reuse only for release PRs when the exact head SHA already has
 * a completed successful verify + build.
 *
 * @param {{
 *   baseRef?: string | null,
 *   headRef?: string | null,
 *   checkRuns: unknown[],
 *   excludeRunId?: string | null
 * }} input
 * @returns {{ reused: boolean, reason: string }}
 */
export function decideReleaseCiReuse(input) {
  if (!isDevToMainReleasePr(input.baseRef, input.headRef)) {
    return {
      reused: false,
      reason: 'not a dev → main release PR; running verify'
    };
  }

  const found = findSuccessfulVerify(
    /** @type {{ name?: string, status?: string, conclusion?: string | null, html_url?: string, check_suite?: { id?: number }, id?: number }[]} */ (
      input.checkRuns
    ),
    { excludeRunId: input.excludeRunId }
  );
  if (found.ok) {
    return {
      reused: true,
      reason: `exact head SHA already has a green ${VERIFY_CHECK_NAME} (${found.detail})`
    };
  }
  return {
    reused: false,
    reason: `${found.detail}; running verify`
  };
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
      'User-Agent': 'canvas-sketch-vibe-ci-release-reuse-verify'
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
 *   baseRef: string,
 *   headRef: string,
 *   excludeRunId?: string | null,
 *   api?: typeof ghApi
 * }} opts
 */
export async function evaluateReleaseCiReuse(opts) {
  const api = opts.api || ghApi;
  if (!isDevToMainReleasePr(opts.baseRef, opts.headRef)) {
    return decideReleaseCiReuse({
      baseRef: opts.baseRef,
      headRef: opts.headRef,
      checkRuns: []
    });
  }
  try {
    const payload = /** @type {{ check_runs?: unknown[] }} */ (
      await api(opts.repo, opts.token, `/commits/${opts.sha}/check-runs?per_page=100`)
    );
    return decideReleaseCiReuse({
      baseRef: opts.baseRef,
      headRef: opts.headRef,
      checkRuns: payload.check_runs || [],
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
  const baseRef = process.env.BASE_REF || '';
  const headRef = process.env.HEAD_REF || '';
  const excludeRunId = process.env.GITHUB_RUN_ID || null;

  if (!repo || !token || !sha) {
    process.stdout.write(
      'reused=false\nreason=missing GH_REPO/GITHUB_REPOSITORY, GH_TOKEN/GITHUB_TOKEN, or GITHUB_SHA\n'
    );
    return;
  }

  const result = await evaluateReleaseCiReuse({
    repo,
    token,
    sha,
    baseRef,
    headRef,
    excludeRunId
  });
  process.stdout.write(`reused=${result.reused ? 'true' : 'false'}\nreason=${result.reason}\n`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(
      `::warning::ci-release-reuse-verify failed: ${error instanceof Error ? error.message : error}`
    );
    process.stdout.write('reused=false\nreason=unexpected error; running verify\n');
  });
}
