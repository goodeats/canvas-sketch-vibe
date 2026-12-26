#!/usr/bin/env node
// Close GitHub issues linked from a PR that just merged into `dev`.
// Belt-and-suspenders for cases where the PR body lacked `Closes #N` (GitHub's
// auto-close keyword) but still named the source issue or a PAT-XXX ticket.
//
//   GH_REPO=owner/name PR_NUMBER=123 PR_MERGED=true GH_TOKEN=… \
//     node --experimental-strip-types scripts/close-linked-issue.ts
//
// Pure helpers below are unit-tested. The main path fetches the PR, resolves
// candidate issue numbers, and closes each open non-PR issue.

import { pathToFileURL } from 'node:url';

/** Labels the agent lanes leave on source issues; strip them when closing. */
export const AGENT_LABELS_TO_REMOVE = Object.freeze(['agent-build', 'agent-local', 'from-local']);

/** Comment posted on each issue this workflow closes. */
export function closedByComment(prNumber: number | string): string {
  return `Closed by #${prNumber} (merged to \`dev\`).`;
}

/**
 * GitHub auto-close keywords that reference `#N` (plain or markdown-linked),
 * optional colon after the keyword, plus our agent-loop `Source issue: #N`
 * line. Does not match `Fixes PAT-123` (no `#`).
 *
 * Examples matched: `Closes #84`, `Fixes: #84`, `Resolves [#84](url)`,
 * `Source issue: #84`.
 */
const LINKED_ISSUE_RE =
  /(?:(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?):?\s+(?:#(\d+)|\[#(\d+)\](?:\([^)]*\))?)|Source issue:\s*#(\d+))/gi;

const PAT_TICKET_RE = /\bPAT-(\d+)\b/gi;

export type IssueLike = {
  number: number;
  title: string;
  state?: string;
  /** Present when the "issue" is actually a pull request. */
  pull_request?: unknown;
  labels?: Array<string | { name?: string | null }>;
};

/**
 * Parse issue numbers from closing keywords and `Source issue: #N` in a PR body.
 * Dedupes while preserving first-seen order.
 */
export function parseLinkedIssueNumbers(body: string | null | undefined): number[] {
  const text = String(body ?? '');
  const seen = new Set<number>();
  const out: number[] = [];
  for (const match of text.matchAll(LINKED_ISSUE_RE)) {
    const raw = match[1] ?? match[2] ?? match[3];
    const n = Number(raw);
    if (!Number.isInteger(n) || n <= 0 || seen.has(n)) continue;
    seen.add(n);
    out.push(n);
  }
  return out;
}

/**
 * Collect `PAT-XXX` ticket ids (uppercased) from free text: PR body, title, or
 * branch name such as `agent/PAT-150`.
 */
export function parsePatTickets(...parts: Array<string | null | undefined>): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of parts) {
    const text = String(part ?? '');
    for (const match of text.matchAll(PAT_TICKET_RE)) {
      const ticket = `PAT-${match[1]}`.toUpperCase();
      if (seen.has(ticket)) continue;
      seen.add(ticket);
      out.push(ticket);
    }
  }
  return out;
}

/**
 * Open non-PR issues whose title starts with `PAT-XXX:` for any of the tickets.
 */
export function matchOpenIssuesByPatTicket(tickets: string[], openIssues: IssueLike[]): number[] {
  if (tickets.length === 0) return [];
  const prefixes = tickets.map((t) => `${t.toUpperCase()}:`);
  const seen = new Set<number>();
  const out: number[] = [];
  for (const issue of openIssues) {
    if (!isCloseableIssue(issue)) continue;
    const title = String(issue.title ?? '');
    const upper = title.toUpperCase();
    if (!prefixes.some((prefix) => upper.startsWith(prefix))) continue;
    if (seen.has(issue.number)) continue;
    seen.add(issue.number);
    out.push(issue.number);
  }
  return out;
}

/** True for an open GitHub issue that is not a pull request. */
export function isCloseableIssue(issue: IssueLike | null | undefined): boolean {
  if (!issue || typeof issue.number !== 'number') return false;
  if (issue.pull_request != null) return false;
  const state = String(issue.state ?? 'open').toLowerCase();
  return state === 'open';
}

/**
 * Union of explicitly linked `#N` refs and PAT-title matches, deduped.
 * Never closes anything when `merged` is false.
 */
export function resolveIssuesToClose(input: {
  merged: boolean;
  prBody?: string | null;
  prTitle?: string | null;
  prBranch?: string | null;
  openIssues?: IssueLike[];
}): number[] {
  if (!input.merged) return [];
  const fromKeywords = parseLinkedIssueNumbers(input.prBody);
  const tickets = parsePatTickets(input.prBody, input.prTitle, input.prBranch);
  const fromPat = matchOpenIssuesByPatTicket(tickets, input.openIssues ?? []);
  const seen = new Set<number>();
  const out: number[] = [];
  for (const n of [...fromKeywords, ...fromPat]) {
    if (seen.has(n)) continue;
    seen.add(n);
    out.push(n);
  }
  return out;
}

/** Labels on an issue that belong in `AGENT_LABELS_TO_REMOVE`. */
export function agentLabelsPresent(issue: IssueLike | null | undefined): string[] {
  const labels = issue?.labels ?? [];
  const names = labels.map((label) => (typeof label === 'string' ? label : String(label?.name ?? '')));
  return AGENT_LABELS_TO_REMOVE.filter((name) => names.includes(name));
}

type GhApi = (path: string, init?: { method?: string; body?: unknown }) => Promise<unknown>;

export function createGhApi(repo: string, token: string): GhApi {
  return async (path, init = {}) => {
    const response = await fetch(`https://api.github.com/repos/${repo}${path}`, {
      method: init.method ?? 'GET',
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${token}`,
        'X-GitHub-Api-Version': '2022-11-28',
        'User-Agent': 'canvas-sketch-vibe-close-linked-issue',
        ...(init.body != null ? { 'Content-Type': 'application/json' } : {})
      },
      body: init.body != null ? JSON.stringify(init.body) : undefined
    });
    if (!response.ok) {
      const text = await response.text();
      throw new Error(`GitHub API ${path} → ${response.status}: ${text.slice(0, 300)}`);
    }
    if (response.status === 204) return null;
    return response.json();
  };
}

async function listOpenIssues(api: GhApi): Promise<IssueLike[]> {
  const issues: IssueLike[] = [];
  for (let page = 1; page <= 20; page += 1) {
    const batch = (await api(`/issues?state=open&per_page=100&page=${page}`)) as IssueLike[];
    if (!Array.isArray(batch) || batch.length === 0) break;
    for (const item of batch) {
      // The issues list includes PRs; drop those up front.
      if (item.pull_request != null) continue;
      issues.push(item);
    }
    if (batch.length < 100) break;
  }
  return issues;
}

/**
 * Close one open issue as completed, comment, and strip agent labels.
 * Returns whether the issue was closed (false when already closed / is a PR).
 */
export async function closeIssueAsCompleted(
  api: GhApi,
  issueNumber: number,
  prNumber: number | string
): Promise<boolean> {
  const issue = (await api(`/issues/${issueNumber}`)) as IssueLike;
  if (!isCloseableIssue(issue)) return false;

  await api(`/issues/${issueNumber}`, {
    method: 'PATCH',
    body: { state: 'closed', state_reason: 'completed' }
  });
  await api(`/issues/${issueNumber}/comments`, {
    method: 'POST',
    body: { body: closedByComment(prNumber) }
  });

  for (const label of agentLabelsPresent(issue)) {
    await api(`/issues/${issueNumber}/labels/${encodeURIComponent(label)}`, {
      method: 'DELETE'
    });
  }
  return true;
}

/** Delays (ms) when the pulls API still reports merged=false right after a squash. */
export const MERGED_RETRY_DELAYS_MS = Object.freeze([0, 500, 1500]);

type PullLike = {
  body?: string | null;
  title?: string;
  head?: { ref?: string };
  merged?: boolean;
};

/**
 * Wait until `/pulls/{n}` reports `merged: true`, or exhaust the retry delays.
 * Used after a GITHUB_TOKEN squash where the merge response succeeded but the
 * subsequent GET can briefly lag (silent skip used to leave linked issues open).
 */
export async function waitForPullRequestMerged(
  api: GhApi,
  prNumber: number,
  delaysMs: readonly number[] = MERGED_RETRY_DELAYS_MS,
  sleep: (ms: number) => Promise<void> = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
): Promise<{ merged: boolean; attempts: number; pr: PullLike | null }> {
  let attempts = 0;
  let last: PullLike | null = null;
  for (const delay of delaysMs) {
    if (delay > 0) await sleep(delay);
    attempts += 1;
    last = (await api(`/pulls/${prNumber}`)) as PullLike;
    if (last.merged) return { merged: true, attempts, pr: last };
  }
  return { merged: false, attempts, pr: last };
}

export async function closeLinkedIssuesForMergedPr(opts: {
  repo: string;
  token: string;
  prNumber: number;
  merged: boolean;
  api?: GhApi;
  /** Test seam for merged-flag retries. */
  mergedRetryDelaysMs?: readonly number[];
  sleep?: (ms: number) => Promise<void>;
  log?: (line: string) => void;
}): Promise<{ closed: number[]; skipped: number[] }> {
  const log = opts.log ?? ((line: string) => console.log(line));
  if (!opts.merged) {
    log(`::notice::PR #${opts.prNumber} was not merged; not closing linked issues`);
    return { closed: [], skipped: [] };
  }
  const api = opts.api ?? createGhApi(opts.repo, opts.token);

  // Defense in depth: never close from a closed-without-merge event. Retry briefly
  // after a GITHUB_TOKEN squash so a lagging `merged` flag cannot skip silently.
  const mergedState = await waitForPullRequestMerged(
    api,
    opts.prNumber,
    opts.mergedRetryDelaysMs ?? MERGED_RETRY_DELAYS_MS,
    opts.sleep
  );
  if (!mergedState.merged || !mergedState.pr) {
    log(
      `::warning::PR #${opts.prNumber} still reports merged=false after ${mergedState.attempts} attempt(s); not closing linked issues`
    );
    return { closed: [], skipped: [] };
  }
  if (mergedState.attempts > 1) {
    log(`::notice::PR #${opts.prNumber}: pulls API reported merged=true on attempt ${mergedState.attempts}`);
  }

  const pr = mergedState.pr;
  const openIssues = await listOpenIssues(api);
  const candidates = resolveIssuesToClose({
    merged: true,
    prBody: pr.body,
    prTitle: pr.title,
    prBranch: pr.head?.ref,
    openIssues
  });

  if (candidates.length === 0) {
    log(`::notice::PR #${opts.prNumber}: no linked open issues to close`);
    return { closed: [], skipped: [] };
  }

  const closed: number[] = [];
  const skipped: number[] = [];
  for (const issueNumber of candidates) {
    // Keyword refs may point at already-closed issues or at the PR itself.
    const didClose = await closeIssueAsCompleted(api, issueNumber, opts.prNumber);
    if (didClose) {
      closed.push(issueNumber);
      log(`::notice::PR #${opts.prNumber}: closed #${issueNumber}`);
    } else {
      skipped.push(issueNumber);
      log(`::notice::PR #${opts.prNumber}: skipped #${issueNumber} (already closed or pull request)`);
    }
  }
  return { closed, skipped };
}

function envFlag(name: string): boolean {
  const raw = String(process.env[name] ?? '')
    .trim()
    .toLowerCase();
  return raw === '1' || raw === 'true' || raw === 'yes';
}

async function main() {
  const repo = process.env.GH_REPO || process.env.GITHUB_REPOSITORY || '';
  const token = process.env.GH_TOKEN || process.env.GITHUB_TOKEN || '';
  const prNumber = Number(process.env.PR_NUMBER || '');
  const merged = envFlag('PR_MERGED');

  if (!repo || !token || !Number.isInteger(prNumber) || prNumber <= 0) {
    throw new Error('Need GH_REPO (or GITHUB_REPOSITORY), GH_TOKEN/GITHUB_TOKEN, and PR_NUMBER');
  }
  if (!merged) {
    console.log(`::notice::PR #${prNumber} was not merged; not closing linked issues`);
    return;
  }

  const result = await closeLinkedIssuesForMergedPr({
    repo,
    token,
    prNumber,
    merged: true
  });
  // Per-issue notices are logged inside closeLinkedIssuesForMergedPr.
  if (result.closed.length > 0 || result.skipped.length > 0) {
    console.log(
      `::notice::PR #${prNumber}: close summary closed=[${result.closed.join(',')}] skipped=[${result.skipped.join(',')}]`
    );
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(`::error::${error instanceof Error ? error.message : error}`);
    process.exit(1);
  });
}
