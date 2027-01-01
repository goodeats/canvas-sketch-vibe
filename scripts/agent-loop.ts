#!/usr/bin/env node
/**
 * Capped Ralph loop for the `agent-build` GitHub Actions workflow.
 *
 * Each iteration: OpenCode (DeepSeek Flash) → `npm run verify` + `npm run build`.
 * Hard caps: iterations, estimated USD, consecutive same-check failures, diff lines.
 *
 *   tsx scripts/agent-loop.ts \
 *     --ticket PAT-139 \
 *     --title-file /tmp/ticket-title.txt \
 *     --body-file /tmp/ticket.md \
 *     --summary-out /tmp/agent-build-summary.json \
 *     --branch agent/PAT-139 \
 *     --run-id 123456789
 *
 * Prefer --title-file / --body-file so backticks in the issue title never pass through
 * bash command substitution. `gh pr create|edit` also uses --body-file.
 * Untrusted failure text must use --failure-file (never argv/shell). The workflow
 * writes only the newest `<!-- agent-local-failure -->` comment from goodeats
 * into that file; other issue comments never reach the model.
 *
 * On success the loop opens/updates the PR, merges latest `origin/dev` into the
 * branch (no rebase / force-push for that step), then adds `automerge` (skipped when
 * the issue has `local-experiment`). Merge conflicts first get a bounded OpenCode pass
 * (`scripts/merge-conflict-resolver.ts`, max 2 iterations / $0.10); protected paths
 * refuse immediately. Failure leaves automerge off and comments on the PR (PAT-210).
 *
 * `--resolve-conflicts` runs only that merge/resolver mode (label workflow).
 *
 * `--resume` (from-local handoff): verify first; green → publish with no model call;
 * red → `buildFixPrompt` only, capped by `--max-diff-lines` vs the handoff SHA.
 *
 * Env: DEEPSEEK_API_KEY (required unless --dry-run, or --resume when verify already
 *      passes), GH_TOKEN / GITHUB_TOKEN for PR, GH_REPO (owner/name), GITHUB_RUN_ID
 *      (fallback for --run-id). Never print secrets.
 */

import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripVTControlCharacters } from 'node:util';
import { exceedsLineCap, parseNumstat } from './diff-line-cap.js';
import {
  DEFAULT_CONFLICT_MAX_ITERATIONS,
  DEFAULT_CONFLICT_MAX_USD,
  postMergeConflictFailureComment,
  resolveMergeConflictsBounded
} from './merge-conflict-resolver.js';
import { isInfraPath } from './pr-guard.js';

export const OPENCODE_CLI_VERSION = '2.3.2';
export const OPENCODE_MODEL = 'deepseek/deepseek-flash';
export const MAX_ITERATIONS = 8;
export const MAX_USD = 2;
export const MAX_CONSECUTIVE_SAME_CHECK = 2;
export const MAX_CI_FAILURES = 2;
export const DEFAULT_MAX_DIFF_LINES = 1000;
export const DEFAULT_CHECKS = ['verify', 'build'];
/** Stages currently run by `npm run verify`; every one must pass before a PR opens. */
export const REQUIRED_VERIFY_GATES = Object.freeze([
  'check:structure',
  'lint',
  'typecheck',
  'test:unit',
  'test:core',
  'test:mcp',
  'build'
]);
/** Resume (`from-local`) workflow passes `--max-diff-lines 40` explicitly; see agent-build.yml. */
export const DEFAULT_RESUME_MAX_DIFF_LINES = 40;
export const LOCAL_EXPERIMENT_LABEL = 'local-experiment';
export const FROM_LOCAL_LABEL = 'from-local';
/**
 * Local-lane handoff comments must include this exact marker. Only the newest comment
 * from a trusted author that carries it is passed to the model (public-repo prompt injection).
 */
export const LOCAL_FAILURE_MARKER = '<!-- agent-local-failure -->';
/**
 * GitHub logins allowed to supply resume failure text.
 * Only the repo owner: the Mac worker posts as `goodeats`. Do not add a free
 * username like `agent-local` that anyone could register on a public repo.
 */
export const LOCAL_FAILURE_TRUSTED_AUTHORS = Object.freeze(['goodeats']);

/**
 * Mirrors `.github/pull_request_template.md` so a missing template still gives the
 * loop a complete set of sections to fill. Keep the headings in sync.
 */
export const DEFAULT_PR_TEMPLATE = `## What this does

Linear: [PAT-xxx](https://linear.app/patndev/issue/PAT-xxx)

Fixes PAT-xxx

<!-- Add Closes #number when applicable. For partial work use Refs instead of closing keywords. -->

<!-- Explain the impact in plain English. Use short bullets, one point each. Keep risks, decisions and test gaps visible. Put optional technical notes last in a collapsed <details> block with <summary>Agent details</summary>. -->

## Review needed

<!-- Omit this section for routine PRs. Otherwise name the reviewer, exact file or blocked decision, impact and evidence. State what to check and how to approve or request changes. For infrastructure, only Pat adds infra-reviewed. Never infer approval from passing CI. -->

## Why

<!-- What problem does this solve? What remains out of scope? -->

## How it was tested

<!-- State observed results, reproduction steps and anything unverified. Link the run when available. -->

- [ ] \`npm run verify\`
- [ ] \`npm run build\`

## Skills & docs

<!-- Name updated files or explain why no change was needed. -->

## Merge requirements

- **Required labels** — List approval labels (including infra-reviewed when applicable), why, and which are present or missing. Say none if verified.
- **Automerge** — State whether enabled, held or planned and why. Name the automerge opt-in label, checks and blockers. Verify live labels before claiming approval or activation.
`;

export const PR_TEMPLATE_PATHS = ['.github/pull_request_template.md', '.github/PULL_REQUEST_TEMPLATE.md'];

/** Peak DeepSeek Flash rates ($ / 1M tokens). Conservative for the $2 cap. */
export const PEAK_RATES_PER_MILLION = Object.freeze({
  inputCacheMiss: 0.3,
  inputCacheHit: 0.006,
  output: 1.2
});

const CHECK_PATTERNS = [
  { name: 'check:structure', re: /check[-:]structure/i },
  { name: 'lint', re: /\blint\b|biome/i },
  { name: 'typecheck', re: /typecheck|error TS\d+/i },
  { name: 'test:unit', re: /test:unit|FAIL\s+.*unit/i },
  { name: 'test:core', re: /test:core|triangle-core/i },
  { name: 'test:mcp', re: /test:mcp|triangle-mcp/i },
  { name: 'build', re: /\bbuild\b|react-router build/i }
];

/**
 * Strip terminal color/control sequences so retry prompts and escalation comments
 * stay readable in GitHub markdown. Wraps Node's VT stripper for a stable export.
 *
 * @param {string} text
 */
export function stripAnsi(text: string): string {
  return stripVTControlCharacters(String(text ?? ''));
}

/**
 * True for lines that usually name the real failure (compiler, Biome error, Vitest,
 * check:structure Fix, npm lifecycle) rather than non-fatal warnings.
 * Passing Biome summaries like "Found 0 errors." are never priority.
 *
 * @param {string} line
 */
export function isPriorityFailureLine(line: string): boolean {
  const s = String(line ?? '');
  // Passing Biome / tool summaries must not crowd out real errors (PAT-307).
  if (/Found 0 errors?\b/i.test(s)) return false;
  if (/\berror TS\d+\b/.test(s)) return true;
  if (/\bFAIL\b/.test(s)) return true;
  if (/\bAssertionError\b/.test(s)) return true;
  if (/\bnpm error\b/i.test(s) || /\bELIFECYCLE\b/.test(s)) return true;
  if (/Lifecycle script `[^`]+` failed/i.test(s)) return true;
  if (/^Fix:/m.test(s.trimStart())) return true;
  if (/Found [1-9]\d* errors?\b/i.test(s)) return true;
  if (/[✖×]/.test(s)) return true;
  // Biome / generic error lines that are not warnings.
  if (/\berror\b/i.test(s) && !/\bwarn(?:ing)?\b/i.test(s)) return true;
  return false;
}

/**
 * Non-fatal noise that drowned retry prompts (~4k of Biome warnings before the error).
 *
 * @param {string} line
 */
export function isFailureNoiseLine(line: string): boolean {
  const s = String(line ?? '');
  if (/[⚠]/.test(s)) return true;
  if (/Found \d+ warnings?\b/i.test(s)) return true;
  if (/\bwarn(?:ing)?\b/i.test(s) && !/\berror\b/i.test(s) && !/\berror TS\d+\b/.test(s)) {
    return true;
  }
  return false;
}

/**
 * Clean verify/build failure text for model prompts and GitHub comments: strip ANSI,
 * drop warning-only noise when real errors exist, and lead with those errors so a
 * short prompt budget still sees the real failure immediately.
 *
 * @param {string} log
 * @param {number} [maxChars]
 */
export function extractFailureExcerpt(log: string, maxChars = 4000): string {
  const limit = Math.max(0, Number(maxChars) || 0);
  const text = stripAnsi(log).replace(/\r\n/g, '\n');
  if (!text.trim() || limit === 0) return '';

  const lines = text.split('\n');
  const priorityLines = lines.filter((line) => isPriorityFailureLine(line));
  const filtered = priorityLines.length > 0 ? lines.filter((line) => !isFailureNoiseLine(line)) : lines;
  const cleaned = filtered.join('\n').trimEnd();
  if (cleaned.length <= limit) return cleaned;

  if (priorityLines.length > 0) {
    const focus = priorityLines.join('\n').trimEnd();
    if (focus.length >= limit) {
      const slice = focus.slice(-limit);
      const nl = slice.indexOf('\n');
      return `… (earlier output omitted)\n${nl === -1 ? slice : slice.slice(nl + 1)}`;
    }
    const mark = '\n\n… (context)\n';
    const room = limit - focus.length - mark.length;
    if (room < 40) return focus;
    const withoutFocus = cleaned.includes(focus)
      ? cleaned
          .replace(focus, '')
          .replace(/\n{3,}/g, '\n\n')
          .trim()
      : cleaned;
    const ctxTail = withoutFocus.slice(-room);
    const nl = ctxTail.indexOf('\n');
    const ctx = (nl === -1 ? ctxTail : ctxTail.slice(nl + 1)).trim();
    return ctx ? `${focus}${mark}${ctx}` : focus;
  }

  const tail = cleaned.slice(-limit);
  const firstNl = tail.indexOf('\n');
  const body = firstNl === -1 ? tail : tail.slice(firstNl + 1);
  return `… (earlier output omitted)\n${body}`;
}

/**
 * @param {{ input?: number, output?: number, reasoning?: number, cache?: { read?: number, write?: number } }} tokens
 * @param {typeof PEAK_RATES_PER_MILLION} [rates]
 */
export function estimateUsdFromTokens(tokens, rates = PEAK_RATES_PER_MILLION) {
  const input = Number(tokens?.input) || 0;
  const output = (Number(tokens?.output) || 0) + (Number(tokens?.reasoning) || 0);
  const cacheRead = Number(tokens?.cache?.read) || 0;
  const cacheWrite = Number(tokens?.cache?.write) || 0;
  const usd =
    (input / 1e6) * rates.inputCacheMiss +
    (cacheRead / 1e6) * rates.inputCacheHit +
    (cacheWrite / 1e6) * rates.inputCacheMiss +
    (output / 1e6) * rates.output;
  return Math.round(usd * 1e6) / 1e6;
}

/**
 * Parse OpenCode `--format json` newline-delimited events for token usage and cost.
 * Prefers provider `cost` on step_finish when present; otherwise rate-card estimate.
 *
 * @param {string} jsonl
 */
export function parseOpenCodeJsonl(jsonl) {
  const tokens = { input: 0, output: 0, reasoning: 0, cache: { read: 0, write: 0 } };
  let reportedCost = 0;
  let sawCost = false;
  let lastText = '';
  for (const line of String(jsonl ?? '').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed.startsWith('{')) continue;
    let event;
    try {
      event = JSON.parse(trimmed);
    } catch {
      continue;
    }
    const type = event?.type ?? event?.part?.type;
    const part = event?.part ?? event;
    if (type === 'text' && typeof part?.text === 'string') {
      lastText = part.text;
    }
    if (type === 'step_finish' || type === 'step-finish') {
      const t = part?.tokens ?? event?.tokens;
      if (t && typeof t === 'object') {
        tokens.input += Number(t.input) || 0;
        tokens.output += Number(t.output) || 0;
        tokens.reasoning += Number(t.reasoning) || 0;
        tokens.cache.read += Number(t.cache?.read) || 0;
        tokens.cache.write += Number(t.cache?.write) || 0;
      }
      if (typeof part?.cost === 'number' || typeof event?.cost === 'number') {
        sawCost = true;
        reportedCost += Number(part?.cost ?? event?.cost) || 0;
      }
    }
  }
  const estimatedUsd = sawCost ? reportedCost : estimateUsdFromTokens(tokens);
  return { tokens, estimatedUsd, reportedCost: sawCost ? reportedCost : null, lastText };
}

const ROOT_SCRIPT_HEADER = /^> canvas-sketch-vibe@\S+ (\S+)[ \t]*$/gm;
const FAILURE_DIAGNOSTIC =
  /check-structure: \d+ problem\(s\)|\berror TS\d+\b|^\s*FAIL\s|\b(?:error|failed|failure):|\b(?:lint|build) failed\b|\bFound [1-9]\d* errors?\b|^npm (?:error|ERR!)/im;

/**
 * npm prints the entire verify chain before any of its stages run. The root
 * lifecycle headers identify execution, and the && chain stops at the first
 * failed stage. Workspace lifecycle headers belong to the enclosing root stage.
 */
export function classifyFailingCheck(output: string, processFailed = false): string {
  // Color codes can wrap the failure markers in captured tool output.
  const text = stripVTControlCharacters(String(output ?? '')).replace(/\r\n/g, '\n');
  const lastScript = Array.from(text.matchAll(ROOT_SCRIPT_HEADER)).at(-1);
  if (lastScript) {
    const [header, name] = lastScript;
    const stageOutput = text.slice(lastScript.index + header.length);
    return CHECK_PATTERNS.some((check) => check.name === name) &&
      (processFailed || FAILURE_DIAGNOSTIC.test(stageOutput))
      ? name
      : 'unknown';
  }

  const matches = CHECK_PATTERNS.filter(({ re }) => re.test(text));
  return matches.length === 1 ? matches[0].name : 'unknown';
}

/**
 * @param {{
 *   iteration: number,
 *   maxIterations?: number,
 *   estimatedUsd: number,
 *   maxUsd?: number,
 *   consecutiveSameCheck: number,
 *   maxConsecutiveSameCheck?: number,
 *   ciFailures?: number,
 *   maxCiFailures?: number,
 *   lastResult?: 'pass' | 'fail' | null
 * }} state
 */
export function decideLoopAction(state) {
  const maxIterations = state.maxIterations ?? MAX_ITERATIONS;
  const maxUsd = state.maxUsd ?? MAX_USD;
  const maxConsecutive = state.maxConsecutiveSameCheck ?? MAX_CONSECUTIVE_SAME_CHECK;
  const maxCiFailures = state.maxCiFailures ?? MAX_CI_FAILURES;
  const ciFailures = Number(state.ciFailures) || 0;

  if (state.lastResult === 'pass') {
    return { action: 'success', reason: 'checks passed' };
  }
  if (state.consecutiveSameCheck >= maxConsecutive) {
    return {
      action: 'escalate',
      reason: `${maxConsecutive} consecutive failures on the same check`
    };
  }
  if (ciFailures >= maxCiFailures) {
    return {
      action: 'escalate',
      reason: `${maxCiFailures} CI failures in one run`
    };
  }
  if (state.iteration >= maxIterations) {
    return { action: 'stop_cap', reason: `hit iteration cap (${maxIterations})` };
  }
  if (state.estimatedUsd >= maxUsd) {
    return { action: 'stop_cap', reason: `hit estimated USD cap ($${maxUsd})` };
  }
  return { action: 'continue', reason: 'within caps' };
}

/**
 * Check recorded verification gates before the loop is allowed to open a PR.
 * Missing gates (for example a required test that never ran) and skipped/failed
 * gates both refuse publication; only explicit `passed` entries count.
 *
 * @param {readonly { name?: string, status?: string }[] | null | undefined} gates
 * @returns {{ ok: boolean, problems: string[], reason: string }}
 */
export function evaluatePublishGates(gates) {
  const byName = new Map<string, string>();
  for (const gate of gates ?? []) {
    const name = String(gate?.name ?? '')
      .trim()
      .toLowerCase();
    if (!name || byName.has(name)) continue;
    byName.set(
      name,
      String(gate?.status ?? 'unknown')
        .trim()
        .toLowerCase() || 'unknown'
    );
  }

  const problems: string[] = [];
  for (const required of REQUIRED_VERIFY_GATES) {
    const status = byName.get(required.toLowerCase());
    if (!status) {
      problems.push(`missing required gate: ${required}`);
    } else if (status !== 'passed') {
      problems.push(`${required} ${status}`);
    }
  }
  return {
    ok: problems.length === 0,
    problems,
    reason: problems.length ? problems.join('; ') : 'all required verification gates passed'
  };
}

const OUT_OF_SCOPE_RULES = [
  {
    category: 'engine-version',
    reason: 'new engine versions are out of scope for agent-build',
    pathRe: /^packages\/triangle-core\/src\/(?:engines\/|engines\.ts$|version\.ts$|engine-info\.ts$)/,
    textRe:
      /\b(?:new|scaffold|add|bump|upgrade|release|create|next)\b[^\n]{0,60}\bengine(?:\s+version)?\b|\bengine\s+version\b|\bENGINE_VERSION\b/i
  },
  {
    category: 'auth',
    reason: 'auth changes are out of scope for agent-build',
    pathRe: /(?:^|\/)[^/]*(?:auth|oauth|login|logout|password|session)[^/]*$/i,
    textRe: /\b(?:auth(?:entication|orization)?|oauth|login|logout|sign[ -]?in|password|session)\b/i
  },
  {
    category: 'security',
    reason: 'security changes are out of scope for agent-build',
    pathRe: /(?:^|\/)[^/]*(?:security|secret|credential)[^/]*$/i,
    textRe: /\b(?:security|secrets?|credentials?|vulnerabilit(?:y|ies)|cve-\d+)\b/i
  }
];

/**
 * Detect ticket scope that must escalate to Pat / Cursor instead of running the loop.
 * Scope is read from the ticket title/labels and the branch's changed paths. Ticket
 * bodies are intentionally not scanned so boilerplate such as "do not change auth"
 * does not trip the gate.
 *
 * @param {{
 *   title?: string | null,
 *   labels?: string[] | string | null,
 *   changedPaths?: readonly string[] | null
 * }} input
 * @returns {{ category: string, reason: string, evidence: string } | null}
 */
export function detectOutOfScope(input) {
  const title = String(input?.title ?? '');
  const labels = Array.isArray(input?.labels)
    ? input.labels
    : String(input?.labels ?? '')
        .split(/[\n,]+/)
        .map((label) => label.trim())
        .filter(Boolean);
  const changedPaths = Array.isArray(input?.changedPaths) ? input.changedPaths : [];

  for (const rule of OUT_OF_SCOPE_RULES) {
    const match = title.match(rule.textRe);
    if (match) return { category: rule.category, reason: rule.reason, evidence: `title: ${match[0]}` };
  }
  for (const rule of OUT_OF_SCOPE_RULES) {
    const path = changedPaths.find((candidate) => rule.pathRe.test(String(candidate ?? '')));
    if (path) return { category: rule.category, reason: rule.reason, evidence: `path: ${path}` };
  }
  const label = labels.find((name) => /^(?:out-of-scope|auth|security|new-engine-version)$/i.test(name));
  if (label) {
    return {
      category: label.toLowerCase() === 'out-of-scope' ? 'scope' : label.toLowerCase(),
      reason: `ticket is marked out-of-scope (${label})`,
      evidence: `label: ${label}`
    };
  }
  return null;
}

/**
 * @param {string} title
 * @param {number | string | null | undefined} issueNumber
 */
export function ticketSlugFrom(title, issueNumber) {
  const fromTitle = String(title ?? '').match(/\bPAT-\d+\b/i);
  if (fromTitle) return fromTitle[0].toUpperCase();
  if (issueNumber != null && String(issueNumber).trim() !== '') {
    return `issue-${issueNumber}`;
  }
  return 'unticketed';
}

/**
 * @param {{
 *   ticket: string,
 *   title: string,
 *   body: string,
 *   agentsMd: string,
 *   failureFeedback?: string | null,
 *   iteration: number,
 *   maxIterations: number
 * }} args
 */
export function buildAgentPrompt(args) {
  const feedback = args.failureFeedback?.trim()
    ? `\n\n## Previous check failures (fix these)\n\n${args.failureFeedback.trim()}\n`
    : '';
  return `You are the agent-build worker for canvas-sketch-vibe (iteration ${args.iteration} of ${args.maxIterations}).

## Ticket ${args.ticket}: ${args.title}

${args.body.trim() || '(no body)'}

## Repository rules (AGENTS.md)

${args.agentsMd.trim()}

## Your job this iteration

1. Implement the ticket with the smallest change that satisfies it.
2. Follow kebab-case filenames, headless boundaries, and frozen-engine rules.
3. Do not print or commit secrets. Do not deploy. Do not touch production hosts (only traingles.com / staging.traingles.com if a URL is needed).
4. Commit logical changes with clear messages. Do not push and do not open a pull request (the harness does that).
5. When you believe the work is done, stop. The harness runs \`npm run verify\` and \`npm run build\` as the eval.
${feedback}`;
}

/**
 * Fix-only prompt for `--resume` (local-lane handoff). Narrower than {@link buildAgentPrompt}.
 *
 * @param {{
 *   ticket: string,
 *   title: string,
 *   body?: string,
 *   agentsMd?: string,
 *   failingOutput: string,
 *   iteration?: number,
 *   maxIterations?: number
 * }} args
 */
export function buildFixPrompt(args) {
  const iteration = args.iteration ?? 1;
  const maxIterations = args.maxIterations ?? 2;
  const output = String(args.failingOutput ?? '').trim() || '(no failing output)';
  return `You are the agent-build resume worker for canvas-sketch-vibe (iteration ${iteration} of ${maxIterations}).

## Ticket ${args.ticket}: ${args.title}

${String(args.body ?? '').trim() || '(no body)'}

## Repository rules (AGENTS.md)

${String(args.agentsMd ?? '').trim()}

## Fix-only pass

1. Fix ONLY the errors shown below.
2. Do not refactor unrelated code.
3. Do not touch files outside the existing branch diff unless required to fix these errors.
4. Commit logical fixes with clear messages. Do not push and do not open a pull request (the harness does that).
5. When you believe the errors are fixed, stop. The harness re-runs \`npm run verify\` and \`npm run build\`.

## Failing check output

\`\`\`
${extractFailureExcerpt(output, 12000) || '(no failing output)'}
\`\`\`
`;
}

/**
 * Parse `git diff --shortstat` into insertions + deletions (changed line count).
 * @param {string} shortstat
 */
export function parseDiffShortstatLineCount(shortstat) {
  const text = String(shortstat ?? '');
  const insertions = Number(/(\d+)\s+insertions?\(\+\)/.exec(text)?.[1] || 0);
  const deletions = Number(/(\d+)\s+deletions?\(-\)/.exec(text)?.[1] || 0);
  return insertions + deletions;
}

/**
 * True when a shortstat reports more changed lines than the resume cap.
 * @param {string} shortstat
 * @param {number} maxDiffLines
 */
export function diffExceedsMaxLines(shortstat, maxDiffLines) {
  const cap = Number(maxDiffLines);
  if (!Number.isFinite(cap) || cap < 0) return false;
  return parseDiffShortstatLineCount(shortstat) > cap;
}

/**
 * Pick the newest local-lane failure comment for `--failure-file`.
 * Ignores everyone except trusted authors, and ignores trusted comments without
 * {@link LOCAL_FAILURE_MARKER} so a public issue cannot inject prompt text.
 *
 * @param {Array<{ id?: number, body?: string | null, created_at?: string, user?: { login?: string | null } | null }>} comments
 * @param {{ trustedLogins?: string[], marker?: string }} [opts]
 * @returns {string} body of the newest match, or empty string
 */
export function pickLocalFailureComment(comments, opts: { trustedLogins?: string[]; marker?: string } = {}) {
  const marker = opts.marker ?? LOCAL_FAILURE_MARKER;
  const trusted = new Set(
    (opts.trustedLogins ?? [...LOCAL_FAILURE_TRUSTED_AUTHORS]).map((login) => String(login).toLowerCase())
  );
  const list = Array.isArray(comments) ? comments : [];
  /** @type {typeof list} */
  const matches = [];
  for (const comment of list) {
    const login = String(comment?.user?.login ?? '').toLowerCase();
    const body = String(comment?.body ?? '');
    if (!trusted.has(login)) continue;
    if (!body.includes(marker)) continue;
    matches.push(comment);
  }
  matches.sort((a, b) => {
    const aTime = Date.parse(String(a.created_at ?? '')) || 0;
    const bTime = Date.parse(String(b.created_at ?? '')) || 0;
    if (aTime !== bTime) return bTime - aTime;
    return (Number(b.id) || 0) - (Number(a.id) || 0);
  });
  return String(matches[0]?.body ?? '').trim();
}

/**
 * Flatten `gh api --paginate` output (one array, or one array per page) into comments.
 * @param {unknown} raw
 * @returns {Array<{ id?: number, body?: string | null, created_at?: string, user?: { login?: string | null } | null }>}
 */
export function flattenIssueCommentPages(raw) {
  if (Array.isArray(raw)) {
    if (raw.length > 0 && Array.isArray(raw[0])) {
      return /** @type {ReturnType<typeof flattenIssueCommentPages>} */ (raw.flat());
    }
    return /** @type {ReturnType<typeof flattenIssueCommentPages>} */ (raw);
  }
  return [];
}

/**
 * Skip `automerge` when the issue carries `local-experiment`.
 * @param {string[] | string | null | undefined} issueLabels
 */
export function shouldAddAutomergeLabel(issueLabels) {
  const labels = Array.isArray(issueLabels)
    ? issueLabels
    : String(issueLabels ?? '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
  return !labels.some((name) => name.toLowerCase() === LOCAL_EXPERIMENT_LABEL);
}

/**
 * Parse a comma-separated or newline-separated labels file / string.
 * @param {string} raw
 * @returns {string[]}
 */
export function parseIssueLabels(raw) {
  return String(raw ?? '')
    .split(/[\n,]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * Stage everything (`git add -A`) then measure `git diff --cached --shortstat <handoffSha>`
 * so untracked files count toward the resume line cap.
 *
 * @param {{
 *   repoRoot: string,
 *   handoffSha: string,
 *   runGit?: typeof run
 * }} opts
 * @returns {{ lineCount: number, shortstat: string, exceeded: (maxDiffLines: number) => boolean }}
 */
export function measureResumeDiffAgainstHandoff(opts) {
  const runGit = opts.runGit || run;
  const repoRoot = opts.repoRoot;
  const handoffSha = String(opts.handoffSha || '').trim();
  runGit('git', ['add', '-A'], { cwd: repoRoot });
  const shortstatResult = runGit('git', ['diff', '--cached', '--shortstat', handoffSha], {
    cwd: repoRoot
  });
  const shortstat = String(shortstatResult.stdout || shortstatResult.stderr || '').trim();
  const lineCount = parseDiffShortstatLineCount(shortstat);
  return {
    lineCount,
    shortstat,
    exceeded: (maxDiffLines) => diffExceedsMaxLines(shortstat, maxDiffLines)
  };
}

/**
 * @param {object} summary
 */
export function formatJobSummaryMarkdown(summary) {
  const lines = [
    `## agent-build summary`,
    '',
    `- **Ticket:** ${summary.ticket}`,
    `- **Result:** ${summary.result}`,
    `- **Iterations:** ${summary.iterations}`,
    `- **Tokens in:** ${summary.tokens?.input ?? 0}`,
    `- **Tokens out:** ${(summary.tokens?.output ?? 0) + (summary.tokens?.reasoning ?? 0)}`,
    `- **Estimated USD:** $${Number(summary.estimatedUsd ?? 0).toFixed(4)}`,
    `- **Branch:** ${summary.branch ?? '(none)'}`,
    `- **PR:** ${summary.prUrl ?? '(none)'}`,
    `- **Model:** ${summary.model ?? OPENCODE_MODEL}`,
    `- **Pricing basis:** ${summary.pricingBasis ?? 'DeepSeek Flash peak rates (cache-miss input $0.30 / output $1.20 per 1M)'}`
  ];
  if (summary.escalateReason) {
    lines.push(`- **Escalation:** ${summary.escalateReason}`);
  }
  if (summary.stopReason) {
    lines.push(`- **Stop reason:** ${summary.stopReason}`);
  }
  return `${lines.join('\n')}\n`;
}

/**
 * Build the PR title without duplicating a leading `<KEY>:` already present in the issue title.
 *
 * @param {string} ticket
 * @param {string} title
 * @param {number} [maxLen=120]
 */
export function formatAgentPrTitle(ticket, title, maxLen = 120) {
  const key = String(ticket || '').trim();
  // Keep backticks / inline code exactly; never strip or shell-evaluate them.
  const raw = String(title || '').trim() || key;
  if (!key) return raw.slice(0, maxLen);
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const alreadyPrefixed = new RegExp(`^${escaped}\\s*:`, 'i').test(raw);
  const formatted = alreadyPrefixed ? raw : `${key}: ${raw}`;
  return formatted.slice(0, maxLen);
}

/**
 * Read a one-line (or first-line) title from a file so the workflow never pastes
 * the title into a bash double-quoted string (which would run backticks).
 *
 * @param {string} filePath
 */
export function readTitleFile(filePath) {
  const text = readFileSync(String(filePath), 'utf8').replace(/^\uFEFF/, '');
  const firstLine = text.split(/\r?\n/)[0] ?? '';
  return firstLine.trimEnd();
}

/**
 * Args for `gh pr create` that pass the body via `--body-file` so backticks,
 * quotes, and newlines in the body never go through a shell word.
 *
 * @param {{ base: string, head: string, title: string, bodyFile: string }} input
 */
export function buildGhPrCreateArgs(input) {
  return [
    'pr',
    'create',
    '--base',
    String(input.base || 'dev'),
    '--head',
    String(input.head || ''),
    '--title',
    String(input.title || ''),
    '--body-file',
    String(input.bodyFile || '')
  ];
}

/**
 * Args for `gh pr edit` with `--body-file` (same quoting rationale as create).
 *
 * @param {{ prUrl: string, title: string, bodyFile: string, addLabels?: string[] }} input
 */
export function buildGhPrEditArgs(input) {
  const args = [
    'pr',
    'edit',
    String(input.prUrl || ''),
    '--title',
    String(input.title || ''),
    '--body-file',
    String(input.bodyFile || '')
  ];
  for (const label of input.addLabels ?? []) {
    if (label) args.push('--add-label', String(label));
  }
  return args;
}

/**
 * First non-empty paragraph of an issue body (skips markdown headings and blank lines).
 *
 * @param {string} body
 */
export function firstIssueParagraph(body) {
  const text = String(body ?? '')
    .replace(/\r\n/g, '\n')
    .trim();
  if (!text) return '';
  const blocks = text.split(/\n\s*\n/);
  for (const block of blocks) {
    const lines = block
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line && !/^#{1,6}\s/.test(line) && !/^[-*]\s*$/.test(line));
    if (lines.length === 0) continue;
    const paragraph = lines.join(' ').replace(/\s+/g, ' ').trim();
    if (paragraph) return paragraph;
  }
  return '';
}

/**
 * Read the shared PR template so the loop and human PRs describe changes the same way.
 *
 * @param {string} repoRoot
 */
export function readPrTemplate(repoRoot) {
  for (const rel of PR_TEMPLATE_PATHS) {
    const file = resolve(String(repoRoot), rel);
    if (existsSync(file)) return readFileSync(file, 'utf8');
  }
  return DEFAULT_PR_TEMPLATE;
}

const PR_SECTION_ALIASES = [
  { key: 'whatThisDoes', re: /^what this does$/i },
  { key: 'review', re: /^review needed$/i },
  { key: 'docs', re: /^skills & docs$/i },
  { key: 'why', re: /^why$/i },
  { key: 'linear', re: /^linear$/i },
  { key: 'howTested', re: /^how (?:it|this) was tested$/i }
];

function sectionKeyForHeading(heading) {
  const clean = String(heading ?? '')
    .replace(/[#*_`]/g, '')
    .replace(/[:：]\s*$/, '')
    .trim();
  return PR_SECTION_ALIASES.find(({ re }) => re.test(clean))?.key ?? null;
}

function cleanSectionText(lines) {
  const text = lines
    .join('\n')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\r/g, '');
  return text
    .split('\n')
    .map((line) => line.replace(/\s+$/g, ''))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Parse a model-filled PR template into named sections.
 * A model that returns prose without headings is treated as `What this does`.
 *
 * @param {string} markdown
 * @returns {{ whatThisDoes: string, why: string, linear: string, howTested: string }}
 */
export function parseFilledPrSections(markdown) {
  const sections = { review: '', docs: '', whatThisDoes: '', why: '', linear: '', howTested: '' };
  const text = String(markdown ?? '')
    .replace(/\r\n/g, '\n')
    .trim();
  if (!text) return sections;

  // Some models still wrap the whole answer in a fence; unwrap one layer.
  const unfenced = text.replace(/^```(?:markdown|md)?\s*\n([\s\S]*?)\n```$/i, '$1').trim();
  const buckets = { review: [], docs: [], whatThisDoes: [], why: [], linear: [], howTested: [] };
  let current = null;
  let sawKnownHeading = false;

  for (const line of unfenced.split('\n')) {
    const heading = line.match(/^#{1,6}\s+(.+?)\s*$/);
    if (heading) {
      const key = sectionKeyForHeading(heading[1]);
      if (key) {
        current = key;
        sawKnownHeading = true;
      } else {
        current = null;
      }
      continue;
    }
    if (
      current === 'whatThisDoes' &&
      /^(Linear:|Source issue:|(?:Fixes|Closes|Refs) (?:PAT-\d+|#\d+))/i.test(line.trim())
    ) {
      buckets.linear.push(line);
      continue;
    }
    if (current) buckets[current].push(line);
  }

  if (!sawKnownHeading) {
    sections.whatThisDoes = cleanSectionText(unfenced.split('\n'));
    return sections;
  }
  for (const [key, lines] of Object.entries(buckets)) {
    sections[key] = cleanSectionText(lines);
  }
  return sections;
}

/**
 * Clean a model's final message without cutting it at a period.
 * Periods inside paths (`scripts/agent-loop.ts`) and inline code stay intact.
 *
 * @param {string} text
 */
export function plainSummaryFromModelText(text) {
  const cleaned = String(text ?? '')
    .replace(/\r\n/g, '\n')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/^\s*#{1,6}\s+.+$/gm, ' ')
    .replace(/^\s*[-*+]\s+/gm, '')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned.length >= 12 ? cleaned : '';
}

function ensureSentence(text) {
  const value = String(text ?? '').trim();
  if (!value) return '';
  return /[.!?]$/.test(value) ? value : `${value}.`;
}

function lastDiffStatLine(diffStat) {
  return (
    String(diffStat ?? '')
      .trim()
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .at(-1) ?? ''
  );
}

/**
 * Fallback description: issue first paragraph (+ optional diff stat); never empty.
 * This is used only when the model-filled template is empty, never the model's
 * final "done" message.
 *
 * @param {{
 *   issueBody?: string | null,
 *   issueTitle?: string | null,
 *   diffStat?: string | null,
 *   ticket?: string | null
 * }} input
 */
export function summarizeAgentPrChange(input) {
  const paragraph = firstIssueParagraph(input.issueBody ?? '');
  const statLine = lastDiffStatLine(input.diffStat);
  if (paragraph) {
    const sentence = ensureSentence(paragraph);
    return statLine ? `${sentence} (${statLine})` : sentence;
  }

  const title = String(input.issueTitle ?? '').trim();
  if (title) return ensureSentence(title);

  const ticket = String(input.ticket ?? '').trim();
  return ticket ? `Agent-build completed for ${ticket}.` : 'Agent-build completed.';
}

function truncateForPrompt(text, maxChars) {
  const value = String(text ?? '');
  if (value.length <= maxChars) return value;
  return `${value.slice(0, maxChars)}\n... (diff truncated; see the branch for the rest)`;
}

/**
 * One extra model call per run: fill the shared template from the diff and issue.
 *
 * @param {{
 *   template?: string | null,
 *   ticket: string,
 *   title: string,
 *   issueBody?: string | null,
 *   diff?: string | null,
 *   diffStat?: string | null,
 *   iterations?: number
 * }} input
 */
export function buildPrBodyPrompt(input) {
  const template = String(input.template || DEFAULT_PR_TEMPLATE).trim();
  const ticket = String(input.ticket ?? '').trim();
  const title = String(input.title ?? '').trim();
  const issueBody = String(input.issueBody ?? '').trim() || '(no body)';
  const diffStat = String(input.diffStat ?? '').trim() || '(no diffstat)';
  const diff = truncateForPrompt(input.diff, 12000) || '(no diff)';
  const iterations = Number(input.iterations) || 1;

  return `You are writing the pull request description for the canvas-sketch-vibe change on ${ticket}: ${title}.

## Ticket

${issueBody}

## PR template to fill in

${template}

## What changed

The loop passed \`npm run verify\` and \`npm run build\` after ${iterations} iteration(s).

Diffstat:

${diffStat}

Diff:

${diff}

## Rules

1. Reply with the filled markdown template only. No preamble, no explanation, and no wrapping code fence.
2. "What this does": 1-3 short plain-English bullets, understandable without reading the diff. Do not cut a sentence at a period inside a file path.
3. "Why": one short bullet explaining the problem or motivation.
4. Immediately below "What this does", keep a single link to ${ticket} and leave the "Fixes ${ticket}" line in place.
5. "How it was tested": state the checks that actually passed (the loop ran \`npm run verify\` and \`npm run build\`). Add manual checks only if the diff makes them obvious.
6. Keep file paths (e.g. \`scripts/agent-loop.ts\`) and inline code exactly as written, including backticks.
7. Use concise bullets throughout. Leave the final Agent details block to the automation. Fill Skills & docs. Only include Review needed for a specific human decision. Explain impact and what to inspect. Never claim approval or add labels.
8. Do not modify files or run tools. This call only writes the PR description.`;
}

function formatAgentDetailPath(path: string): string {
  const value = String(path ?? '');
  const prefix = value
    .slice(0, 160)
    .replace(/[\p{C}\p{Zl}\p{Zp}`]/gu, (char) => `\\u{${char.codePointAt(0)?.toString(16)}}`);
  return `  - \`${prefix || '(empty)'}${value.length > 160 ? '…' : ''}\``;
}

/**
 * Structured agent-build PR body: template sections first, loop stats collapsed.
 * Missing sections fall back to the issue's first paragraph plus diffstat, then
 * the issue title, so the body is never empty.
 *
 * @param {{
 *   ticket: string,
 *   localExperiment?: boolean,
 *   pathCheckFailed?: boolean,
 *   changedPaths?: string[],
 *   sections?: { review?: string, docs?: string, whatThisDoes?: string, why?: string, linear?: string, howTested?: string } | null,
 *   issueBody?: string | null,
 *   issueTitle?: string | null,
 *   diffStat?: string | null,
 *   issueNumber?: string | number | null,
 *   iterations: number,
 *   tokens: { input?: number, output?: number, reasoning?: number },
 *   estimatedUsd: number,
 *   runUrl?: string | null
 * }} input
 */
export function buildAgentPrBody(input) {
  const ticket = String(input.ticket || '').trim();
  const sections = input.sections ?? {};
  const tokensIn = Number(input.tokens?.input) || 0;
  const tokensOut = (Number(input.tokens?.output) || 0) + (Number(input.tokens?.reasoning) || 0);
  const usd = Number(input.estimatedUsd) || 0;
  const issueNumber =
    input.issueNumber != null && String(input.issueNumber).trim() !== ''
      ? String(input.issueNumber).trim()
      : null;
  const runUrl = input.runUrl ? String(input.runUrl).trim() : '';

  const issueParagraph = firstIssueParagraph(input.issueBody ?? '');
  const fallback = summarizeAgentPrChange({
    issueBody: input.issueBody,
    issueTitle: input.issueTitle,
    diffStat: input.diffStat,
    ticket
  });
  const whatThisDoes = ensureSentence(String(sections.whatThisDoes ?? '').trim()) || fallback;
  const why =
    String(sections.why ?? '').trim() ||
    (issueParagraph
      ? 'Addresses the problem described in the linked issue.'
      : `Addresses the ${ticket || 'linked'} work described below.`);
  const linearFromModel = String(sections.linear ?? '')
    .split('\n')
    .filter((line) => !/^(fixes|closes|resolves)\s+/i.test(line.trim()))
    .filter((line) => !/^source issue:\s*/i.test(line.trim()))
    .join('\n')
    .trim();
  const howTested =
    String(sections.howTested ?? '').trim() ||
    [
      `- [x] \`npm run verify\` (agent-build iteration ${input.iterations})`,
      `- [x] \`npm run build\``,
      `- [ ] Review the agent-build summary artifact on the workflow run`
    ].join('\n');

  const linearLines = [];
  if (/^PAT-\d+$/i.test(ticket)) {
    const key = ticket.toUpperCase();
    linearLines.push(`Linear: [${key}](https://linear.app/patndev/issue/${key})`);
  } else if (linearFromModel) {
    linearLines.push(linearFromModel);
  }
  if (issueNumber) {
    linearLines.push(`Source issue: #${issueNumber}`);
  }
  if (linearLines.length === 0) {
    linearLines.push('No linked ticket.');
  }

  const bullet = (value: string) => (/^([-*+]|\d+[.)])\s/.test(value) ? value : '- ' + value);
  const paths = input.changedPaths ?? [];
  const infra = paths.filter(isInfraPath);
  const approval = infra.length
    ? 'Pat’s `infra-reviewed` is required for the infrastructure files below.'
    : input.pathCheckFailed || !paths.length
      ? 'Unknown. Check the diff for infrastructure before merging.'
      : 'None. No infrastructure files changed.';
  const mergePlan = input.localExperiment
    ? 'Held for manual review because `local-experiment` blocks automatic merges.'
    : infra.length || input.pathCheckFailed || !paths.length
      ? 'Check infrastructure approval first. Automatic merge requires `automerge` and passing checks.'
      : 'No infrastructure gate. The worker requests `automerge` after syncing `dev`. Checks must pass.';
  const review = [];
  if (input.pathCheckFailed)
    review.push(
      '- Changed files could not be listed. Inspect the diff for infrastructure changes before merging.'
    );
  if (infra.length) {
    review.push('**Pat’s review required** — these files trigger the infrastructure gate.');
    for (const path of infra) {
      const check = path.startsWith('.github/workflows/')
        ? 'Check triggers, permissions and which failures block merges.'
        : path.startsWith('reference')
          ? 'Confirm the reference changes are intentional.'
          : path.includes('Dockerfile') || path.endsWith('.toml')
            ? 'Check runtime changes, deployment targets and rollback.'
            : 'Verify dependency versions and unexpected transitive changes.';
      review.push('- `' + path.replace(/[^a-zA-Z0-9._/-]/g, '?') + '` — ' + check);
    }
    review.push('- Pat can add `infra-reviewed` after review or request changes.');
  }
  if (sections.review) review.push(bullet(sections.review));
  const lines = ['## What this does', '', ...linearLines, ''];
  if (ticket) {
    lines.push(`Fixes ${ticket}`, '');
  }
  // GitHub auto-closes the source issue on merge to the default branch (`dev`)
  // when this keyword is present. The close-linked-issue workflow is the backup.
  if (issueNumber) {
    lines.push(`Closes #${issueNumber}`, '');
  }
  lines.push(
    bullet(whatThisDoes),
    '',
    ...(review.length ? ['## Review needed', '', ...review, ''] : []),
    '## Why',
    '',
    bullet(why),
    ''
  );
  lines.push('## How it was tested', '', howTested, '');

  lines.push('## Skills & docs', '', sections.docs || 'Documentation impact was not recorded.', '');

  lines.push(
    '## Merge requirements',
    '',
    '- **Required approval labels** — ' + approval,
    '- **Automerge** — ' + mergePlan,
    ''
  );
  const detailPaths = paths.slice(0, 20).map(formatAgentDetailPath);
  if (paths.length > detailPaths.length) {
    detailPaths.push(`  - … ${paths.length - detailPaths.length} more`);
  }
  const detailLines = [
    '<details>',
    '<summary>Agent details</summary>',
    '',
    `- Iterations: ${input.iterations}`,
    `- Tokens in/out: ${tokensIn} / ${tokensOut}`,
    `- Estimated USD: $${usd.toFixed(4)} (DeepSeek Flash peak rate card; see run artifact)`,
    `- Files touched: ${input.changedPaths ? paths.length : 'unknown'}`,
    ...detailPaths
  ];
  if (runUrl) {
    detailLines.push(`- Run: ${runUrl}`);
  }
  detailLines.push('', '</details>', '');

  return `${lines.join('\n').trimEnd()}\n\n${detailLines.join('\n')}`;
}

/**
 * Actions run URL when GitHub env is present.
 *
 * @param {{
 *   serverUrl?: string | null,
 *   repository?: string | null,
 *   runId?: string | number | null
 * }} [env]
 */
export function agentBuildRunUrl(
  env: { serverUrl?: string | null; repository?: string | null; runId?: string | number | null } = {}
) {
  const server = String(env.serverUrl || process.env.GITHUB_SERVER_URL || 'https://github.com').replace(
    /\/$/,
    ''
  );
  const repo = String(env.repository || process.env.GITHUB_REPOSITORY || '').trim();
  const runId = env.runId != null && String(env.runId).trim() !== '' ? String(env.runId).trim() : '';
  if (!repo || !runId) return null;
  return `${server}/${repo}/actions/runs/${runId}`;
}

/**
 * Pick the publish branch for a successful agent-build run.
 * Prefer a stable `agent/<ticket>` so there is at most one open PR per ticket.
 * Only move to `agent/<ticket>-<runId>` when that head already has a merged PR.
 *
 * @param {{
 *   ticketBranch: string,
 *   runId?: string | null,
 *   openPrUrl?: string | null,
 *   hasMergedPr?: boolean
 * }} input
 * @returns {{ branch: string | null, reason: string }}
 */
export function pickAgentPublishBranch(input) {
  const ticketBranch = String(input.ticketBranch || '').trim();
  if (!ticketBranch) {
    return { branch: null, reason: 'ticket branch is empty' };
  }
  if (input.openPrUrl) {
    return {
      branch: ticketBranch,
      reason: 'open PR exists for ticket branch; reuse it (one PR per ticket)'
    };
  }
  if (input.hasMergedPr) {
    const runId = input.runId != null ? String(input.runId).trim() : '';
    if (!runId) {
      return {
        branch: null,
        reason: 'ticket branch has a merged PR but run id is missing'
      };
    }
    return {
      branch: `${ticketBranch}-${runId}`,
      reason: 'ticket branch already has a merged PR; use a per-run branch'
    };
  }
  return { branch: ticketBranch, reason: 'use stable ticket branch' };
}

/**
 * Decide push mode and PR create vs update for a chosen head branch.
 * Stale remote heads (no open PR) are overwritten with --force-with-lease against
 * the fetched SHA so a re-run after a failed `gh pr create` does not non-fast-forward.
 *
 * @param {{
 *   remoteBranchExists?: boolean,
 *   remoteBranchSha?: string | null,
 *   openPrUrl?: string | null
 * }} input
 * @returns {{
 *   pushMode: 'create' | 'force-with-lease' | 'none',
 *   expectedRemoteSha: string | null,
 *   prAction: 'create' | 'update' | 'none',
 *   existingPrUrl: string | null,
 *   reason: string
 * }}
 */
export function decidePushAndPrAction(input) {
  const openPrUrl = input.openPrUrl || null;
  const remoteBranchExists = Boolean(input.remoteBranchExists);
  const remoteBranchSha = remoteBranchExists && input.remoteBranchSha ? String(input.remoteBranchSha) : null;

  if (openPrUrl) {
    return {
      pushMode: remoteBranchExists ? 'force-with-lease' : 'create',
      expectedRemoteSha: remoteBranchSha,
      prAction: 'update',
      existingPrUrl: openPrUrl,
      reason: 'open PR exists; update head and skip gh pr create'
    };
  }

  if (remoteBranchExists) {
    return {
      pushMode: 'force-with-lease',
      expectedRemoteSha: remoteBranchSha,
      prAction: 'create',
      existingPrUrl: null,
      reason: 'remote branch exists without an open PR; force-with-lease then create PR'
    };
  }

  return {
    pushMode: 'create',
    expectedRemoteSha: null,
    prAction: 'create',
    existingPrUrl: null,
    reason: 'fresh remote branch; push and create PR'
  };
}

/**
 * Full publish plan for the ticket branch (and optional per-run remote state).
 *
 * @param {{
 *   ticketBranch: string,
 *   runId?: string | null,
 *   ticketRemoteExists?: boolean,
 *   ticketRemoteSha?: string | null,
 *   ticketOpenPrUrl?: string | null,
 *   ticketHasMergedPr?: boolean,
 *   perRunRemoteExists?: boolean,
 *   perRunRemoteSha?: string | null,
 *   perRunOpenPrUrl?: string | null
 * }} input
 */
export function planAgentPublish(input) {
  const picked = pickAgentPublishBranch({
    ticketBranch: input.ticketBranch,
    runId: input.runId,
    openPrUrl: input.ticketOpenPrUrl,
    hasMergedPr: input.ticketHasMergedPr
  });
  if (!picked.branch) {
    return {
      ok: false,
      branch: null,
      pushMode: 'none',
      expectedRemoteSha: null,
      prAction: 'none',
      existingPrUrl: null,
      reason: picked.reason,
      pushArgs: null
    };
  }

  const isPerRun = picked.branch !== String(input.ticketBranch || '').trim();
  const pushDecision = decidePushAndPrAction({
    remoteBranchExists: isPerRun ? input.perRunRemoteExists : input.ticketRemoteExists,
    remoteBranchSha: isPerRun ? input.perRunRemoteSha : input.ticketRemoteSha,
    openPrUrl: isPerRun ? input.perRunOpenPrUrl : input.ticketOpenPrUrl
  });

  const pushArgs = buildGitPushArgs({
    branch: picked.branch,
    pushMode: pushDecision.pushMode,
    expectedRemoteSha: pushDecision.expectedRemoteSha
  });

  return {
    ok: true,
    branch: picked.branch,
    pushMode: pushDecision.pushMode,
    expectedRemoteSha: pushDecision.expectedRemoteSha,
    prAction: pushDecision.prAction,
    existingPrUrl: pushDecision.existingPrUrl,
    reason: `${picked.reason}; ${pushDecision.reason}`,
    pushArgs
  };
}

/**
 * @param {{
 *   branch: string,
 *   pushMode: 'create' | 'force-with-lease' | 'none',
 *   expectedRemoteSha?: string | null
 * }} input
 * @returns {string[] | null}
 */
export function buildGitPushArgs(input) {
  const branch = String(input.branch || '').trim();
  if (!branch || input.pushMode === 'none') return null;
  const refspec = `HEAD:refs/heads/${branch}`;
  if (input.pushMode === 'force-with-lease') {
    if (input.expectedRemoteSha) {
      return [
        'push',
        `--force-with-lease=refs/heads/${branch}:${input.expectedRemoteSha}`,
        '-u',
        'origin',
        refspec
      ];
    }
    return ['push', '--force-with-lease', '-u', 'origin', refspec];
  }
  return ['push', '-u', 'origin', refspec];
}

/**
 * Read remote branch SHA and open/merged PRs for a head branch name.
 *
 * @param {{
 *   repoRoot: string,
 *   headBranch: string,
 *   runGit?: typeof run,
 *   runGh?: typeof gh
 * }} opts
 */
export function inspectRemotePublishState(opts) {
  const runGit = opts.runGit || run;
  const runGh = opts.runGh || gh;
  const { repoRoot, headBranch } = opts;

  const ls = runGit('git', ['ls-remote', '--heads', 'origin', headBranch], { cwd: repoRoot });
  const line = String(ls.stdout || '')
    .trim()
    .split('\n')
    .map((l) => l.trim())
    .find(Boolean);
  let remoteBranchSha = null;
  if (line) {
    const sha = line.split(/\s+/)[0];
    if (sha && /^[0-9a-f]{7,40}$/i.test(sha)) remoteBranchSha = sha;
  }
  const remoteBranchExists = Boolean(remoteBranchSha);

  const open = runGh(
    ['pr', 'list', '--head', headBranch, '--state', 'open', '--json', 'url', '--limit', '1'],
    { cwd: repoRoot }
  );
  let openPrUrl = null;
  try {
    const arr = JSON.parse(open.stdout || '[]');
    if (Array.isArray(arr) && arr[0]?.url) openPrUrl = String(arr[0].url);
  } catch {
    openPrUrl = null;
  }

  const merged = runGh(
    ['pr', 'list', '--head', headBranch, '--state', 'merged', '--json', 'url', '--limit', '1'],
    { cwd: repoRoot }
  );
  let hasMergedPr = false;
  try {
    const arr = JSON.parse(merged.stdout || '[]');
    hasMergedPr = Array.isArray(arr) && arr.length > 0;
  } catch {
    hasMergedPr = false;
  }

  return { remoteBranchExists, remoteBranchSha, openPrUrl, hasMergedPr };
}

/**
 * Fetch `origin/<base>` and merge it into HEAD with a normal merge commit.
 * Prefer merge over rebase so the publish path never force-pushes just to absorb
 * concurrent `dev` landings (PAT-210). Call this after the PR exists and before
 * adding the `automerge` label.
 *
 * @param {{
 *   repoRoot: string,
 *   baseBranch?: string,
 *   runGit?: typeof run
 * }} opts
 * @returns {{
 *   ok: boolean,
 *   conflict: boolean,
 *   alreadyUpToDate: boolean,
 *   reason: string,
 *   output: string
 * }}
 */
export function mergeLatestDevIntoBranch(opts) {
  const runGit = opts.runGit || run;
  const repoRoot = opts.repoRoot;
  const baseBranch = String(opts.baseBranch || 'dev').trim() || 'dev';
  const remoteRef = `origin/${baseBranch}`;

  const fetch = runGit('git', ['fetch', 'origin', baseBranch], { cwd: repoRoot });
  if (fetch.status !== 0) {
    const output = `${fetch.stdout}\n${fetch.stderr}`.trim();
    return {
      ok: false,
      conflict: false,
      alreadyUpToDate: false,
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
      reason: `already up to date with ${remoteRef}`,
      output: ''
    };
  }

  const merge = runGit('git', ['merge', '--no-edit', remoteRef], { cwd: repoRoot });
  const output = `${merge.stdout}\n${merge.stderr}`.trim();
  if (merge.status !== 0) {
    runGit('git', ['merge', '--abort'], { cwd: repoRoot });
    const conflict = /CONFLICT|Automatic merge failed|fix conflicts/i.test(output);
    return {
      ok: false,
      conflict,
      alreadyUpToDate: false,
      reason: conflict
        ? `merge conflict while merging ${remoteRef} into the PR branch`
        : `git merge ${remoteRef} failed: ${output || 'unknown error'}`,
      output
    };
  }

  return {
    ok: true,
    conflict: false,
    alreadyUpToDate: false,
    reason: `merged ${remoteRef} into the PR branch`,
    output
  };
}

/**
 * PR comment when merging latest `dev` fails before the automerge label.
 *
 * @param {{ baseBranch?: string, mergeOutput?: string }} [input]
 */
export function buildMergeDevConflictComment(input: { baseBranch?: string; mergeOutput?: string } = {}) {
  const baseBranch = String(input.baseBranch || 'dev').trim() || 'dev';
  const snippet = String(input.mergeOutput || '')
    .trim()
    .slice(-4000);
  return [
    '## agent-build: could not merge latest `dev`',
    '',
    `Automerge was **not** applied because merging \`origin/${baseBranch}\` into this branch failed` +
      (snippet && /CONFLICT|Automatic merge failed|fix conflicts/i.test(snippet) ? ' with a conflict.' : '.'),
    'Resolve the conflict (or re-run `agent-build` after updating the branch), then add the `automerge` label yourself if the PR is ready.',
    '',
    '<details><summary>Merge output</summary>',
    '',
    '```',
    snippet || '(no merge output)',
    '```',
    '',
    '</details>',
    ''
  ].join('\n');
}

/**
 * Args for adding a single label after the pre-automerge merge step.
 *
 * @param {{ prUrl: string, label?: string }} input
 */
export function buildGhPrAddLabelArgs(input) {
  return ['pr', 'edit', String(input.prUrl || ''), '--add-label', String(input.label || 'automerge')];
}

/**
 * After the PR is open/updated: merge latest `dev`, push if needed, then add `automerge`
 * (unless `addAutomergeLabel` is false, e.g. `local-experiment` issues).
 * On conflict or merge failure, leave the label off, comment on the PR, and fail.
 *
 * @param {{
 *   repoRoot: string,
 *   branch: string,
 *   prUrl: string,
 *   baseBranch?: string,
 *   addAutomergeLabel?: boolean,
 *   runGit?: typeof run,
 *   runGh?: typeof gh
 * }} opts
 * @returns {{
 *   ok: boolean,
 *   labeled: boolean,
 *   alreadyUpToDate: boolean,
 *   conflict: boolean,
 *   reason: string,
 *   output: string
 * }}
 */
export async function updateBranchFromDevThenAutomerge(opts) {
  const runGit = opts.runGit || run;
  const runGh = opts.runGh || gh;
  const repoRoot = opts.repoRoot;
  const branch = String(opts.branch || '').trim();
  const prUrl = String(opts.prUrl || '').trim();
  const baseBranch = String(opts.baseBranch || 'dev').trim() || 'dev';
  const addAutomergeLabel = opts.addAutomergeLabel !== false;
  const enableConflictResolver = opts.enableConflictResolver !== false;
  const dryRun = Boolean(opts.dryRun);
  const maxConflictIterations = Number(opts.maxConflictIterations ?? DEFAULT_CONFLICT_MAX_ITERATIONS);
  const maxConflictUsd = Number(opts.maxConflictUsd ?? DEFAULT_CONFLICT_MAX_USD);
  const runOpencode =
    opts.runOpencode ||
    ((cmd, args, o) =>
      run(cmd, args, {
        ...o,
        env: { ...process.env, ...o?.env, DEEPSEEK_API_KEY: process.env.DEEPSEEK_API_KEY }
      }));
  const runVerifyAndBuild =
    opts.runVerifyAndBuild ||
    (() => {
      const verify = run('npm', ['run', 'verify'], { cwd: repoRoot, shell: false });
      if (verify.status !== 0) return verify;
      return run('npm', ['run', 'build'], { cwd: repoRoot, shell: false });
    });

  if (!prUrl) {
    return {
      ok: false,
      labeled: false,
      alreadyUpToDate: false,
      conflict: false,
      reason: 'PR URL is missing; cannot merge latest dev or add automerge',
      output: ''
    };
  }

  const legacyMerge = !enableConflictResolver
    ? mergeLatestDevIntoBranch({
        repoRoot,
        baseBranch,
        runGit
      })
    : null;

  const resolvedMerge = enableConflictResolver
    ? await resolveMergeConflictsBounded({
        repoRoot,
        runGit,
        runOpencode,
        runVerifyAndBuild,
        maxIterations: maxConflictIterations,
        maxUsd: maxConflictUsd,
        dryRun
      })
    : null;

  if (!resolvedMerge && !legacyMerge) {
    throw new Error('merge step internal error: no merge result');
  }
  const merged = resolvedMerge ?? {
    ...legacyMerge,
    conflictedFiles: [] as string[],
    refusedPaths: [] as string[],
    verifyOutput: '',
    estimatedUsd: 0,
    iterations: 0,
    resolvedByModel: false
  };

  if (!merged.ok) {
    postMergeConflictFailureComment({
      repoRoot,
      prUrl,
      runGh,
      baseBranch,
      failure: {
        conflictedFiles: merged.conflictedFiles,
        refusedPaths: merged.refusedPaths,
        reason: merged.reason,
        output: merged.output,
        verifyOutput: merged.verifyOutput,
        estimatedUsd: merged.estimatedUsd,
        iterations: merged.iterations,
        resolvedByModel: merged.resolvedByModel
      }
    });
    process.stderr.write(`::error::${merged.reason}\n`);
    if (merged.output) {
      process.stderr.write(`${merged.output}\n`);
    }
    return {
      ok: false,
      labeled: false,
      alreadyUpToDate: false,
      conflict: merged.conflict,
      reason: merged.reason,
      output: merged.output
    };
  }

  if (!merged.alreadyUpToDate) {
    if (!branch) {
      return {
        ok: false,
        labeled: false,
        alreadyUpToDate: false,
        conflict: false,
        reason: 'branch name is missing; cannot push merge of latest dev',
        output: merged.output
      };
    }
    const push = runGit('git', ['push', 'origin', `HEAD:refs/heads/${branch}`], {
      cwd: repoRoot
    });
    if (push.status !== 0) {
      const output = `${push.stdout}\n${push.stderr}`.trim();
      const reason = `git push after merging origin/${baseBranch} failed: ${output || 'unknown error'}`;
      process.stderr.write(`::error::${reason}\n`);
      return {
        ok: false,
        labeled: false,
        alreadyUpToDate: false,
        conflict: false,
        reason,
        output
      };
    }
  }

  if (!addAutomergeLabel) {
    process.stdout.write(
      merged.alreadyUpToDate
        ? `PR branch already includes origin/${baseBranch}; skipped automerge (local-experiment).\n`
        : `Merged origin/${baseBranch} into ${branch}; skipped automerge (local-experiment).\n`
    );
    return {
      ok: true,
      labeled: false,
      alreadyUpToDate: merged.alreadyUpToDate,
      conflict: false,
      reason: 'skipped automerge label',
      output: merged.output
    };
  }

  const labeled = runGh(buildGhPrAddLabelArgs({ prUrl, label: 'automerge' }), {
    cwd: repoRoot
  });
  if (labeled.status !== 0) {
    const output = `${labeled.stdout}\n${labeled.stderr}`.trim();
    const reason = `gh pr edit --add-label automerge failed: ${output || 'unknown error'}`;
    process.stderr.write(`::error::${reason}\n`);
    return {
      ok: false,
      labeled: false,
      alreadyUpToDate: merged.alreadyUpToDate,
      conflict: false,
      reason,
      output
    };
  }

  process.stdout.write(
    merged.alreadyUpToDate
      ? `PR branch already includes origin/${baseBranch}; added automerge.\n`
      : `Merged origin/${baseBranch} into ${branch} and added automerge.\n`
  );
  return {
    ok: true,
    labeled: true,
    alreadyUpToDate: merged.alreadyUpToDate,
    conflict: false,
    reason: merged.reason,
    output: merged.output
  };
}

function parseArgs(argv) {
  /** @type {Record<string, string | boolean>} */
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) continue;
    const key = a.slice(2);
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

function run(cmd, args, opts = {}) {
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

function gh(args, opts = {}) {
  const token = process.env.GH_TOKEN || process.env.GITHUB_TOKEN || '';
  return run('gh', args, {
    ...opts,
    env: { ...process.env, ...(token ? { GH_TOKEN: token, GITHUB_TOKEN: token } : {}) }
  });
}

function opencodeArgs(prompt) {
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

function mergeTokenUsage(total, parsed) {
  return {
    input: total.input + parsed.tokens.input,
    output: total.output + parsed.tokens.output,
    reasoning: total.reasoning + parsed.tokens.reasoning,
    cache: {
      read: total.cache.read + parsed.tokens.cache.read,
      write: total.cache.write + parsed.tokens.cache.write
    }
  };
}

function appendFailure(history, iteration, check, log) {
  const snippet = extractFailureExcerpt(log, 4000);
  return `${history}\n\n### Iteration ${iteration} failed on \`${check}\`\n\`\`\`\n${snippet}\n\`\`\`\n`;
}

export function diffLineCapFailure(numstat: string, cap: number): string | null {
  const stats = parseNumstat(numstat);
  if (!exceedsLineCap(stats, cap)) return null;

  return `Diff line cap exceeded: ${stats.files} files, ${stats.added} lines added, ${stats.deleted} lines deleted, ${stats.total} total lines (cap: ${cap}).`;
}

function resolveMaxDiffLines(flag: string | boolean | undefined, env: string | undefined): number {
  const value = flag ?? env ?? String(DEFAULT_MAX_DIFF_LINES);
  const cap = Number(value);
  if (typeof value !== 'string' || !/^\d+$/.test(value) || !Number.isSafeInteger(cap)) {
    throw new Error('--max-diff-lines / AGENT_MAX_DIFF_LINES must be a non-negative integer');
  }
  return cap;
}

/**
 * Label workflow (`resolve-conflicts`): merge `origin/dev`, bounded OpenCode resolution, push.
 *
 * @param {ReturnType<typeof parseArgs>} args
 */
export async function runConflictResolverMode(args) {
  const repoRoot = resolve(String(args.cwd || process.cwd()));
  const prUrl = String(args['pr-url'] || '').trim();
  const branch = String(args.branch || '').trim();
  const summaryOut = resolve(String(args['summary-out'] || 'resolve-conflicts-summary.json'));
  const dryRun = Boolean(args['dry-run']);
  const maxIterations = Number(args['max-conflict-iterations'] ?? DEFAULT_CONFLICT_MAX_ITERATIONS);
  const maxUsd = Number(args['max-conflict-usd'] ?? DEFAULT_CONFLICT_MAX_USD);
  const runId =
    args['run-id'] != null && String(args['run-id']).trim() !== ''
      ? String(args['run-id']).trim()
      : process.env.GITHUB_RUN_ID || null;

  if (!prUrl) throw new Error('--pr-url is required with --resolve-conflicts');
  if (!branch) throw new Error('--branch is required with --resolve-conflicts');
  if (!dryRun && !process.env.DEEPSEEK_API_KEY) {
    throw new Error('DEEPSEEK_API_KEY is required unless --dry-run');
  }

  mkdirSync(dirname(summaryOut), { recursive: true });

  const runOpencode = (cmd, opArgs, opts) =>
    run(cmd, opArgs, {
      ...opts,
      env: { ...process.env, ...opts?.env, DEEPSEEK_API_KEY: process.env.DEEPSEEK_API_KEY }
    });
  const runVerifyAndBuild = () => {
    const verify = run('npm', ['run', 'verify'], { cwd: repoRoot, shell: false });
    if (verify.status !== 0) return verify;
    return run('npm', ['run', 'build'], { cwd: repoRoot, shell: false });
  };

  const merged = await resolveMergeConflictsBounded({
    repoRoot,
    runGit: run,
    runOpencode,
    runVerifyAndBuild,
    maxIterations,
    maxUsd,
    dryRun
  });

  let pushOk = true;
  let pushReason = '';
  if (merged.ok && !merged.alreadyUpToDate && !dryRun) {
    const push = run('git', ['push', 'origin', `HEAD:refs/heads/${branch}`], { cwd: repoRoot });
    if (push.status !== 0) {
      pushOk = false;
      pushReason = `git push after conflict resolution failed: ${push.stderr || push.stdout}`;
      process.stderr.write(`::error::${pushReason}\n`);
    }
  }

  const ok = merged.ok && pushOk;
  if (!ok) {
    postMergeConflictFailureComment({
      repoRoot,
      prUrl,
      runGh: gh,
      failure: {
        conflictedFiles: merged.conflictedFiles,
        refusedPaths: merged.refusedPaths,
        reason: pushOk ? merged.reason : pushReason,
        output: merged.output,
        verifyOutput: merged.verifyOutput,
        estimatedUsd: merged.estimatedUsd,
        iterations: merged.iterations
      }
    });
    process.stderr.write(`::error::${pushOk ? merged.reason : pushReason}\n`);
  }

  const summary = {
    mode: 'resolve-conflicts',
    result: ok ? 'success' : 'failed',
    prUrl,
    branch,
    alreadyUpToDate: merged.alreadyUpToDate,
    resolvedByModel: merged.resolvedByModel,
    iterations: merged.iterations,
    estimatedUsd: merged.estimatedUsd,
    conflictedFiles: merged.conflictedFiles,
    refusedPaths: merged.refusedPaths,
    stopReason: ok ? merged.reason : pushOk ? merged.reason : pushReason,
    runUrl: agentBuildRunUrl({ runId })
  };
  writeFileSync(summaryOut, `${JSON.stringify(summary, null, 2)}\n`);
  const githubSummary = process.env.GITHUB_STEP_SUMMARY;
  if (githubSummary) {
    writeFileSync(
      githubSummary,
      `### resolve-conflicts\n\n- result: **${summary.result}**\n- iterations: ${summary.iterations}\n- USD: $${summary.estimatedUsd.toFixed(4)}\n`,
      { flag: 'a' }
    );
  }
  if (!ok) {
    const err = new Error(summary.stopReason) as Error & { exitCode?: number };
    err.exitCode = 1;
    throw err;
  }
  return summary;
}

/**
 * @param {ReturnType<typeof parseArgs>} args
 */
export async function runAgentLoop(args) {
  if (args['resolve-conflicts']) {
    return runConflictResolverMode(args);
  }
  const ticket = String(args.ticket || '');
  if (!ticket) throw new Error('--ticket is required');
  const titleFile = args['title-file'] ? resolve(String(args['title-file'])) : null;
  const title = titleFile ? readTitleFile(titleFile) : String(args.title || ticket);
  const bodyFile = args['body-file'] ? resolve(String(args['body-file'])) : null;
  const body = bodyFile ? readFileSync(bodyFile, 'utf8') : String(args.body || '');
  const repoRoot = resolve(String(args.cwd || process.cwd()));
  const agentsPath = args['agents-file']
    ? resolve(String(args['agents-file']))
    : resolve(repoRoot, 'AGENTS.md');
  const agentsMd = existsSync(agentsPath) ? readFileSync(agentsPath, 'utf8') : '';
  const summaryOut = resolve(String(args['summary-out'] || 'agent-build-summary.json'));
  let branch = String(args.branch || `agent/${ticket}`);
  const ticketBranch = branch;
  const runId =
    args['run-id'] != null && String(args['run-id']).trim() !== ''
      ? String(args['run-id']).trim()
      : process.env.GITHUB_RUN_ID || null;
  const dryRun = Boolean(args['dry-run']);
  const skipPr = Boolean(args['skip-pr']) || dryRun;
  const resume = Boolean(args.resume);
  const maxIterations = Number(args['max-iterations'] || MAX_ITERATIONS);
  const maxUsd = Number(args['max-usd'] || MAX_USD);
  // In resume mode the CLI override applies only to changes since handoff.
  const branchLimit = resolveMaxDiffLines(
    resume ? undefined : args['max-diff-lines'],
    process.env.AGENT_MAX_DIFF_LINES
  );
  const repairLimit = resume
    ? resolveMaxDiffLines(args['max-diff-lines'] ?? String(DEFAULT_RESUME_MAX_DIFF_LINES), undefined)
    : null;
  const baseRef = 'origin/dev';
  const issueNumber = args['issue-number'] != null ? String(args['issue-number']) : null;
  const commentTarget = args['comment-target'] ? String(args['comment-target']) : issueNumber;
  const labelsFile = args['issue-labels-file'] ? resolve(String(args['issue-labels-file'])) : null;
  const issueLabels = labelsFile
    ? parseIssueLabels(existsSync(labelsFile) ? readFileSync(labelsFile, 'utf8') : '')
    : parseIssueLabels(String(args['issue-labels'] || ''));
  const addAutomergeLabel = shouldAddAutomergeLabel(issueLabels);
  const failureFile = args['failure-file'] ? resolve(String(args['failure-file'])) : null;
  const priorFailureNotes =
    failureFile && existsSync(failureFile) ? readFileSync(failureFile, 'utf8').trim() : '';

  mkdirSync(dirname(summaryOut), { recursive: true });

  /** @type {import('node:child_process').SpawnSyncReturns<string> | ReturnType<typeof run>} */
  let lastCheck = { status: 1, stdout: '', stderr: '' };
  let failureFeedback = priorFailureNotes ? `${priorFailureNotes}\n` : '';
  let consecutiveSameCheck = 0;
  let ciFailures = 0;
  let lastFailingCheck = null;
  /** @type {Array<{ name: string, status: 'passed' | 'failed' | 'skipped' }>} */
  let lastGates = [];
  let tokens = { input: 0, output: 0, reasoning: 0, cache: { read: 0, write: 0 } };
  let estimatedUsd = 0;
  let result = 'failed';
  let stopReason = '';
  let escalateReason = '';
  let prUrl = null;
  let iterationsRun = 0;
  /** When true, publish without an extra model call to fill the PR template. */
  let skipPrBodyModel = resume;
  /** @type {string | null} */
  let handoffSha = null;

  const writeSummary = () => {
    const summary = {
      ticket,
      title,
      result,
      iterations: iterationsRun,
      tokens,
      estimatedUsd,
      branch,
      prUrl,
      model: OPENCODE_MODEL,
      opencodeCli: OPENCODE_CLI_VERSION,
      pricingBasis:
        'DeepSeek Flash peak rates (cache-miss input $0.30 / cache-hit $0.006 / output $1.20 per 1M); prefers OpenCode step_finish.cost when present',
      stopReason: stopReason || null,
      escalateReason: escalateReason || null,
      dryRun,
      resume
    };
    writeFileSync(summaryOut, `${JSON.stringify(summary, null, 2)}\n`);
    const md = formatJobSummaryMarkdown(summary);
    const githubSummary = process.env.GITHUB_STEP_SUMMARY;
    if (githubSummary) {
      writeFileSync(githubSummary, md, { flag: 'a' });
    }
    return summary;
  };

  const runVerifyAndBuild = () => {
    const verifyStageNames = REQUIRED_VERIFY_GATES.filter((name) => name !== 'build');
    const verify = run('npm', ['run', 'verify'], { cwd: repoRoot, shell: false });
    if (verify.status !== 0) {
      const failingCheck = classifyFailingCheck(`${verify.stdout}\n${verify.stderr}`, true);
      const failedIndex = verifyStageNames.indexOf(failingCheck);
      lastGates = [
        ...verifyStageNames.map((name, index) => ({
          name,
          status:
            failedIndex === -1
              ? ('skipped' as const)
              : index < failedIndex
                ? ('passed' as const)
                : index === failedIndex
                  ? ('failed' as const)
                  : ('skipped' as const)
        })),
        { name: 'build', status: 'skipped' as const }
      ];
      return verify;
    }
    const build = run('npm', ['run', 'build'], { cwd: repoRoot, shell: false });
    lastGates = [
      ...verifyStageNames.map((name) => ({ name, status: 'passed' as const })),
      { name: 'build', status: build.status === 0 ? ('passed' as const) : ('failed' as const) }
    ];
    return {
      status: build.status,
      stdout: `${verify.stdout}\n${build.stdout}`,
      stderr: `${verify.stderr}\n${build.stderr}`
    };
  };

  const postEscalationComment = (failingCheck, extraReason) => {
    if (dryRun || !commentTarget) return;
    const bodyMd = [
      `## agent-build escalation`,
      '',
      extraReason
        ? extraReason
        : `Stopped after ${consecutiveSameCheck} consecutive failures on \`${failingCheck}\`.`,
      '',
      `- Ticket: \`${ticket}\``,
      `- Iterations: ${iterationsRun}`,
      `- Estimated USD: $${estimatedUsd.toFixed(4)}`,
      `- Branch: \`${branch}\``,
      resume ? `- Mode: resume (from-local)` : null,
      '',
      `Pat: take over (Cursor Auto is fine), or re-label after fixing the stuck check.`,
      '',
      '```',
      extractFailureExcerpt(`${lastCheck.stdout}\n${lastCheck.stderr}`, 2500),
      '```'
    ]
      .filter((line) => line != null)
      .join('\n');
    const commentPath = resolve(repoRoot, '.git', 'agent-build-escalation-comment.md');
    mkdirSync(dirname(commentPath), { recursive: true });
    writeFileSync(commentPath, bodyMd);
    gh(['issue', 'comment', commentTarget, '--body-file', commentPath], { cwd: repoRoot });
  };

  const checkResumeDiffCap = () => {
    if (repairLimit === null || !handoffSha || dryRun) return null;
    // Stage first so untracked files count; --cached vs handoff SHA is the full delta.
    const measured = measureResumeDiffAgainstHandoff({ repoRoot, handoffSha });
    if (measured.exceeded(repairLimit)) {
      return {
        reason: `resume diff exceeds --max-diff-lines (${repairLimit}): ${measured.shortstat || 'no shortstat'}`,
        shortstat: measured.shortstat
      };
    }
    return null;
  };

  /** PAT-278: cap committed diff size vs merge base on `origin/dev` (numstat, added + deleted). */
  const checkOriginDevDiffCap = (): string | null => {
    if (dryRun) return null;
    const numstat = run('git', ['diff', '--numstat', `${baseRef}...HEAD`], { cwd: repoRoot });
    if (numstat.status !== 0) {
      return `Could not check the diff line cap: ${numstat.stderr.trim() || numstat.error?.message || `git diff exited ${numstat.status}`}`;
    }
    return diffLineCapFailure(numstat.stdout, branchLimit);
  };

  const stopForBranchLimit = () => {
    const failure = checkOriginDevDiffCap();
    if (!failure) return false;
    stopReason = failure;
    if (failure.startsWith('Could not check the diff line cap:')) {
      result = 'error';
    } else {
      result = 'escalated';
      escalateReason = failure;
      postEscalationComment('diff-cap', failure);
    }
    return true;
  };

  const getChangedPaths = (): string[] | null => {
    const changed = run('git', ['diff', '--name-only', '--no-renames', '-z', `${baseRef}...HEAD`], {
      cwd: repoRoot
    });
    if (changed.status !== 0) return null;
    return changed.stdout.split('\0').filter(Boolean);
  };

  const stopForOutOfScopeChanges = () => {
    if (dryRun) return false;
    const paths = getChangedPaths();
    if (!paths) return false;
    const scope = detectOutOfScope({ changedPaths: paths });
    if (!scope) return false;
    result = 'escalated';
    escalateReason = `${scope.reason} (${scope.evidence})`;
    stopReason = escalateReason;
    postEscalationComment('out-of-scope', `Escalated: ${escalateReason}`);
    return true;
  };

  const ticketScope = detectOutOfScope({ title, labels: issueLabels });
  if (ticketScope) {
    result = 'escalated';
    escalateReason = `${ticketScope.reason} (${ticketScope.evidence})`;
    stopReason = escalateReason;
    postEscalationComment('out-of-scope', `Escalated: ${escalateReason}`);
  }

  if (result === 'failed' && !dryRun && !process.env.DEEPSEEK_API_KEY) {
    // Resume that already passes verify still needs a key only for optional PR-body fill;
    // we skip that fill in resume mode, but publish still needs gh — key check stays for
    // non-resume. For resume, allow missing key only when we never call the model.
    if (!resume) {
      result = 'error';
      stopReason = 'DEEPSEEK_API_KEY is not set';
      writeSummary();
      throw new Error(stopReason);
    }
  }

  // Ensure we are on the agent branch from current HEAD (workflow checks out/creates it).
  if (!dryRun) {
    run('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { cwd: repoRoot });
    if (resume) {
      const sha = run('git', ['rev-parse', 'HEAD'], { cwd: repoRoot });
      handoffSha = String(sha.stdout || '').trim() || null;
    }
  }

  // --resume: evaluate the handed-off branch before any model call.
  if (result === 'failed' && resume && !stopForBranchLimit()) {
    if (dryRun) {
      lastCheck = { status: 0, stdout: 'ok', stderr: '' };
    } else {
      lastCheck = runVerifyAndBuild();
    }
    if (lastCheck.status === 0) {
      result = 'success';
      stopReason = 'checks passed (resume, no model call)';
      skipPrBodyModel = true;
    } else if (!dryRun && !process.env.DEEPSEEK_API_KEY) {
      result = 'error';
      stopReason = 'DEEPSEEK_API_KEY is not set';
      writeSummary();
      throw new Error(stopReason);
    } else {
      failureFeedback = appendFailure(
        failureFeedback,
        0,
        classifyFailingCheck(`${lastCheck.stdout}\n${lastCheck.stderr}`, true),
        `${lastCheck.stdout}\n${lastCheck.stderr}`
      );
    }
  }

  if (result === 'failed') {
    for (let iteration = 1; iteration <= maxIterations; iteration++) {
      const pre = decideLoopAction({
        iteration: iteration - 1,
        maxIterations,
        estimatedUsd,
        maxUsd,
        consecutiveSameCheck,
        ciFailures,
        lastResult: null
      });
      if (pre.action === 'stop_cap') {
        result = 'escalated';
        escalateReason = pre.reason;
        stopReason = escalateReason;
        postEscalationComment('cap', `Stopped: ${escalateReason}`);
        break;
      }

      iterationsRun = iteration;
      const prompt = resume
        ? buildFixPrompt({
            ticket,
            title,
            body,
            agentsMd,
            failingOutput: failureFeedback || `${lastCheck.stdout}\n${lastCheck.stderr}`,
            iteration,
            maxIterations
          })
        : buildAgentPrompt({
            ticket,
            title,
            body,
            agentsMd,
            failureFeedback,
            iteration,
            maxIterations
          });

      if (dryRun) {
        // Simulate one failing then one passing iteration for harness smoke without API calls.
        if (iteration === 1) {
          lastCheck = {
            status: 1,
            stdout: '',
            stderr: 'error TS2304: dry-run simulated typecheck failure'
          };
        } else {
          lastCheck = { status: 0, stdout: 'ok', stderr: '' };
        }
      } else {
        const oc = run('opencode', opencodeArgs(prompt), {
          cwd: repoRoot,
          env: {
            ...process.env,
            DEEPSEEK_API_KEY: process.env.DEEPSEEK_API_KEY
          }
        });
        const parsed = parseOpenCodeJsonl(`${oc.stdout}\n${oc.stderr}`);
        tokens = mergeTokenUsage(tokens, parsed);
        estimatedUsd = Math.round((estimatedUsd + parsed.estimatedUsd) * 1e6) / 1e6;

        if (stopForBranchLimit()) break;
        if (stopForOutOfScopeChanges()) break;

        const overDiff = checkResumeDiffCap();
        if (overDiff) {
          result = 'escalated';
          escalateReason = overDiff.reason;
          stopReason = escalateReason;
          postEscalationComment('diff-cap', escalateReason);
          break;
        }

        lastCheck = runVerifyAndBuild();
      }

      if (estimatedUsd >= maxUsd && lastCheck.status !== 0) {
        result = 'escalated';
        escalateReason = `hit estimated USD cap ($${maxUsd})`;
        stopReason = escalateReason;
        postEscalationComment('cap', `Stopped: ${escalateReason}`);
        break;
      }

      if (lastCheck.status === 0) {
        const overDiff = checkResumeDiffCap();
        if (overDiff) {
          result = 'escalated';
          escalateReason = overDiff.reason;
          stopReason = escalateReason;
          postEscalationComment('diff-cap', escalateReason);
          break;
        }
        result = 'success';
        stopReason = 'checks passed';
        break;
      }

      const failingCheck = classifyFailingCheck(`${lastCheck.stdout}\n${lastCheck.stderr}`, true);
      ciFailures += 1;
      if (failingCheck === lastFailingCheck) {
        consecutiveSameCheck += 1;
      } else {
        consecutiveSameCheck = 1;
        lastFailingCheck = failingCheck;
      }
      failureFeedback = appendFailure(
        failureFeedback,
        iteration,
        failingCheck,
        `${lastCheck.stdout}\n${lastCheck.stderr}`
      );

      const decision = decideLoopAction({
        iteration,
        maxIterations,
        estimatedUsd,
        maxUsd,
        consecutiveSameCheck,
        ciFailures,
        lastResult: 'fail'
      });
      if (decision.action === 'escalate') {
        result = 'escalated';
        escalateReason = `${decision.reason}: ${failingCheck}`;
        stopReason = escalateReason;
        postEscalationComment(
          failingCheck,
          decision.reason.includes('CI failures')
            ? `Stopped after ${decision.reason} (last check: \`${failingCheck}\`).`
            : null
        );
        break;
      }
      if (decision.action === 'stop_cap') {
        result = 'escalated';
        escalateReason = decision.reason;
        stopReason = escalateReason;
        postEscalationComment(failingCheck, `Stopped: ${escalateReason}`);
        break;
      }
    }
  }

  if (result === 'success' && !skipPr) {
    const gateCheck = evaluatePublishGates(lastGates);
    if (!gateCheck.ok) {
      result = 'failed';
      stopReason = `verification gates did not pass: ${gateCheck.reason}`;
    } else {
      stopForOutOfScopeChanges();
    }
  }

  if (result === 'success' && !skipPr) {
    const hasDiff = run('git', ['diff', '--quiet', `${baseRef}...HEAD`], { cwd: repoRoot });
    // diff --quiet exits 1 when there is a diff
    const unpushed = run('git', ['log', '--oneline', `${baseRef}..HEAD`], { cwd: repoRoot });
    if (hasDiff.status === 0 && !unpushed.stdout.trim()) {
      result = 'failed';
      stopReason = 'checks passed but there is no commit difference from origin/dev';
    } else {
      const ticketState = inspectRemotePublishState({ repoRoot, headBranch: ticketBranch });
      /** @type {ReturnType<typeof inspectRemotePublishState> | null} */
      let perRunState = null;
      const picked = pickAgentPublishBranch({
        ticketBranch,
        runId,
        openPrUrl: ticketState.openPrUrl,
        hasMergedPr: ticketState.hasMergedPr
      });
      if (picked.branch && picked.branch !== ticketBranch) {
        perRunState = inspectRemotePublishState({ repoRoot, headBranch: picked.branch });
      }
      const plan = planAgentPublish({
        ticketBranch,
        runId,
        ticketRemoteExists: ticketState.remoteBranchExists,
        ticketRemoteSha: ticketState.remoteBranchSha,
        ticketOpenPrUrl: ticketState.openPrUrl,
        ticketHasMergedPr: ticketState.hasMergedPr,
        perRunRemoteExists: perRunState?.remoteBranchExists,
        perRunRemoteSha: perRunState?.remoteBranchSha,
        perRunOpenPrUrl: perRunState?.openPrUrl
      });

      if (!plan.ok || !plan.pushArgs || !plan.branch) {
        result = 'error';
        stopReason = `publish plan failed: ${plan.reason}`;
      } else {
        branch = plan.branch;
        const push = run('git', plan.pushArgs, { cwd: repoRoot });
        if (push.status !== 0) {
          result = 'error';
          stopReason = `git push failed: ${push.stderr || push.stdout}`;
        } else {
          const diffStat = run('git', ['diff', '--stat', `${baseRef}...HEAD`], {
            cwd: repoRoot
          });
          const diff = run('git', ['diff', `${baseRef}...HEAD`], { cwd: repoRoot });
          const prTemplate = readPrTemplate(repoRoot);
          /** @type {{ whatThisDoes: string, why: string, linear: string, howTested: string }} */
          let sections = { whatThisDoes: '', why: '', linear: '', howTested: '' };
          // Resume with a green handoff skips every model call, including PR-body fill.
          if (!skipPrBodyModel && process.env.DEEPSEEK_API_KEY) {
            const fill = run(
              'opencode',
              opencodeArgs(
                buildPrBodyPrompt({
                  template: prTemplate,
                  ticket,
                  title,
                  issueBody: body,
                  diff: diff.stdout,
                  diffStat: diffStat.stdout,
                  iterations: iterationsRun
                })
              ),
              {
                cwd: repoRoot,
                env: {
                  ...process.env,
                  DEEPSEEK_API_KEY: process.env.DEEPSEEK_API_KEY
                }
              }
            );
            const fillParsed = parseOpenCodeJsonl(`${fill.stdout}\n${fill.stderr}`);
            tokens = mergeTokenUsage(tokens, fillParsed);
            estimatedUsd = Math.round((estimatedUsd + fillParsed.estimatedUsd) * 1e6) / 1e6;
            // Failed fill → empty sections → issue paragraph + diffstat fallback.
            if (fill.status === 0) {
              sections = parseFilledPrSections(fillParsed.lastText);
            }
          }
          const prTitle = formatAgentPrTitle(ticket, title);
          const paths = run('git', ['diff', '--name-only', '--no-renames', '-z', `${baseRef}...HEAD`], {
            cwd: repoRoot
          });
          const prBody = buildAgentPrBody({
            localExperiment: !addAutomergeLabel,
            pathCheckFailed: paths.status !== 0,
            changedPaths: paths.stdout.split('\0').filter(Boolean),
            ticket,
            sections,
            issueBody: body,
            issueTitle: title,
            diffStat: diffStat.stdout,
            issueNumber,
            iterations: iterationsRun,
            tokens,
            estimatedUsd,
            runUrl: agentBuildRunUrl({ runId })
          });
          const prBodyPath = resolve(repoRoot, '.git', 'agent-build-pr-body.md');
          mkdirSync(dirname(prBodyPath), { recursive: true });
          writeFileSync(prBodyPath, prBody);
          if (plan.prAction === 'update' && plan.existingPrUrl) {
            prUrl = plan.existingPrUrl;
            const edited = gh(
              buildGhPrEditArgs({
                prUrl,
                title: prTitle,
                bodyFile: prBodyPath
              }),
              { cwd: repoRoot }
            );
            if (edited.status !== 0) {
              result = 'error';
              stopReason = `gh pr edit failed: ${edited.stderr || edited.stdout}`;
            }
          } else {
            const created = gh(
              buildGhPrCreateArgs({
                base: 'dev',
                head: branch,
                title: prTitle,
                bodyFile: prBodyPath
              }),
              { cwd: repoRoot }
            );
            const urlMatch = `${created.stdout}\n${created.stderr}`.match(
              /https:\/\/github\.com\/[^\s]+\/pull\/\d+/
            );
            prUrl = urlMatch ? urlMatch[0] : null;
            if (created.status !== 0 || !prUrl) {
              result = 'error';
              stopReason = `gh pr create failed: ${created.stderr || created.stdout}`;
            }
          }
          // PAT-210: absorb the latest `dev` with a merge commit, then label.
          // Conflict → comment + no automerge (concurrent landings no longer race the label).
          // PAT-300: `local-experiment` skips the automerge label after merge.
          if (result === 'success' && prUrl) {
            const preLabel = await updateBranchFromDevThenAutomerge({
              repoRoot,
              branch,
              prUrl,
              baseBranch: 'dev',
              addAutomergeLabel,
              maxConflictIterations: Number(
                args['max-conflict-iterations'] ?? DEFAULT_CONFLICT_MAX_ITERATIONS
              ),
              maxConflictUsd: Number(args['max-conflict-usd'] ?? DEFAULT_CONFLICT_MAX_USD),
              dryRun
            });
            if (!preLabel.ok) {
              result = preLabel.conflict ? 'failed' : 'error';
              stopReason = preLabel.reason;
            }
          }
        }
      }
    }
  }

  const summary = writeSummary();
  if (result !== 'success') {
    const code = result === 'escalated' || result === 'capped' ? 2 : 1;
    const err = new Error(stopReason || result) as Error & { summary?: unknown; exitCode?: number };
    err.summary = summary;
    err.exitCode = code;
    throw err;
  }
  return summary;
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
  const args = parseArgs(process.argv.slice(2));
  runAgentLoop(args)
    .then((summary) => {
      process.stdout.write(`${JSON.stringify(summary)}\n`);
      process.exit(0);
    })
    .catch((err) => {
      const message = err instanceof Error ? err.message : String(err);
      process.stderr.write(`${message}\n`);
      process.exit(err?.exitCode ?? 1);
    });
}
