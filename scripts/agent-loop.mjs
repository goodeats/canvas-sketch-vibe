#!/usr/bin/env node
/**
 * Capped Ralph loop for the `agent-build` GitHub Actions workflow.
 *
 * Each iteration: OpenCode (DeepSeek Flash) → `npm run verify` + `npm run build`.
 * Hard caps: iterations, estimated USD, consecutive same-check failures.
 *
 *   node scripts/agent-loop.mjs \
 *     --ticket PAT-139 \
 *     --title "..." \
 *     --body-file /tmp/ticket.md \
 *     --summary-out /tmp/agent-build-summary.json \
 *     --branch agent/PAT-139
 *
 * Env: DEEPSEEK_API_KEY (required unless --dry-run), GH_TOKEN / GITHUB_TOKEN for PR,
 *      GH_REPO (owner/name). Never print secrets.
 */

import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const OPENCODE_CLI_VERSION = '2.3.2';
export const OPENCODE_MODEL = 'deepseek/deepseek-flash';
export const MAX_ITERATIONS = 8;
export const MAX_USD = 2;
export const MAX_CONSECUTIVE_SAME_CHECK = 2;
export const DEFAULT_CHECKS = ['verify', 'build'];

/** Peak DeepSeek Flash rates ($ / 1M tokens). Conservative for the $2 cap. */
export const PEAK_RATES_PER_MILLION = Object.freeze({
  inputCacheMiss: 0.3,
  inputCacheHit: 0.006,
  output: 1.2
});

const CHECK_PATTERNS = [
  { name: 'check:structure', re: /check:structure|npm run check:structure/i },
  { name: 'lint', re: /\blint\b|biome/i },
  { name: 'typecheck', re: /typecheck|error TS\d+/i },
  { name: 'test:unit', re: /test:unit|FAIL\s+.*unit/i },
  { name: 'test:core', re: /test:core|triangle-core/i },
  { name: 'test:mcp', re: /test:mcp|triangle-mcp/i },
  { name: 'build', re: /\bbuild\b|react-router build/i }
];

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

/**
 * @param {string} output
 * @returns {string}
 */
export function classifyFailingCheck(output) {
  const text = String(output ?? '');
  for (const { name, re } of CHECK_PATTERNS) {
    if (re.test(text)) return name;
  }
  return 'unknown';
}

/**
 * @param {{
 *   iteration: number,
 *   maxIterations?: number,
 *   estimatedUsd: number,
 *   maxUsd?: number,
 *   consecutiveSameCheck: number,
 *   maxConsecutiveSameCheck?: number,
 *   lastResult?: 'pass' | 'fail' | null
 * }} state
 */
export function decideLoopAction(state) {
  const maxIterations = state.maxIterations ?? MAX_ITERATIONS;
  const maxUsd = state.maxUsd ?? MAX_USD;
  const maxConsecutive = state.maxConsecutiveSameCheck ?? MAX_CONSECUTIVE_SAME_CHECK;

  if (state.lastResult === 'pass') {
    return { action: 'success', reason: 'checks passed' };
  }
  if (state.consecutiveSameCheck >= maxConsecutive) {
    return {
      action: 'escalate',
      reason: `${maxConsecutive} consecutive failures on the same check`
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

function appendFailure(history, iteration, check, log) {
  const snippet = String(log).slice(-4000);
  return `${history}\n\n### Iteration ${iteration} failed on \`${check}\`\n\`\`\`\n${snippet}\n\`\`\`\n`;
}

/**
 * @param {ReturnType<typeof parseArgs>} args
 */
export async function runAgentLoop(args) {
  const ticket = String(args.ticket || '');
  if (!ticket) throw new Error('--ticket is required');
  const title = String(args.title || ticket);
  const bodyFile = args['body-file'] ? resolve(String(args['body-file'])) : null;
  const body = bodyFile ? readFileSync(bodyFile, 'utf8') : String(args.body || '');
  const repoRoot = resolve(String(args.cwd || process.cwd()));
  const agentsPath = args['agents-file']
    ? resolve(String(args['agents-file']))
    : resolve(repoRoot, 'AGENTS.md');
  const agentsMd = existsSync(agentsPath) ? readFileSync(agentsPath, 'utf8') : '';
  const summaryOut = resolve(String(args['summary-out'] || 'agent-build-summary.json'));
  const branch = String(args.branch || `agent/${ticket}`);
  const dryRun = Boolean(args['dry-run']);
  const skipPr = Boolean(args['skip-pr']) || dryRun;
  const maxIterations = Number(args['max-iterations'] || MAX_ITERATIONS);
  const maxUsd = Number(args['max-usd'] || MAX_USD);
  const issueNumber = args['issue-number'] != null ? String(args['issue-number']) : null;
  const commentTarget = args['comment-target'] ? String(args['comment-target']) : issueNumber;

  mkdirSync(dirname(summaryOut), { recursive: true });

  /** @type {import('node:child_process').SpawnSyncReturns<string> | ReturnType<typeof run>} */
  let lastCheck = { status: 1, stdout: '', stderr: '' };
  let failureFeedback = '';
  let consecutiveSameCheck = 0;
  let lastFailingCheck = null;
  let tokens = { input: 0, output: 0, reasoning: 0, cache: { read: 0, write: 0 } };
  let estimatedUsd = 0;
  let result = 'failed';
  let stopReason = '';
  let escalateReason = '';
  let prUrl = null;
  let iterationsRun = 0;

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
      dryRun
    };
    writeFileSync(summaryOut, `${JSON.stringify(summary, null, 2)}\n`);
    const md = formatJobSummaryMarkdown(summary);
    const githubSummary = process.env.GITHUB_STEP_SUMMARY;
    if (githubSummary) {
      writeFileSync(githubSummary, md, { flag: 'a' });
    }
    return summary;
  };

  if (!dryRun && !process.env.DEEPSEEK_API_KEY) {
    result = 'error';
    stopReason = 'DEEPSEEK_API_KEY is not set';
    writeSummary();
    throw new Error(stopReason);
  }

  // Ensure we are on the agent branch from current HEAD (workflow checks out/creates it).
  if (!dryRun) {
    run('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { cwd: repoRoot });
  }

  for (let iteration = 1; iteration <= maxIterations; iteration++) {
    const pre = decideLoopAction({
      iteration: iteration - 1,
      maxIterations,
      estimatedUsd,
      maxUsd,
      consecutiveSameCheck,
      lastResult: null
    });
    if (pre.action === 'stop_cap') {
      result = 'capped';
      stopReason = pre.reason;
      break;
    }

    iterationsRun = iteration;
    const prompt = buildAgentPrompt({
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
      const oc = run(
        'opencode',
        [
          'run',
          '--standalone',
          '--auto',
          '--archived',
          '--format',
          'json',
          '--model',
          OPENCODE_MODEL,
          prompt
        ],
        {
          cwd: repoRoot,
          env: {
            ...process.env,
            DEEPSEEK_API_KEY: process.env.DEEPSEEK_API_KEY
          }
        }
      );
      const parsed = parseOpenCodeJsonl(`${oc.stdout}\n${oc.stderr}`);
      tokens = {
        input: tokens.input + parsed.tokens.input,
        output: tokens.output + parsed.tokens.output,
        reasoning: tokens.reasoning + parsed.tokens.reasoning,
        cache: {
          read: tokens.cache.read + parsed.tokens.cache.read,
          write: tokens.cache.write + parsed.tokens.cache.write
        }
      };
      estimatedUsd = Math.round((estimatedUsd + parsed.estimatedUsd) * 1e6) / 1e6;

      lastCheck = run('npm', ['run', 'verify'], { cwd: repoRoot, shell: false });
      if (lastCheck.status === 0) {
        const build = run('npm', ['run', 'build'], { cwd: repoRoot, shell: false });
        lastCheck = {
          status: build.status,
          stdout: `${lastCheck.stdout}\n${build.stdout}`,
          stderr: `${lastCheck.stderr}\n${build.stderr}`
        };
      }
    }

    if (estimatedUsd >= maxUsd && lastCheck.status !== 0) {
      result = 'capped';
      stopReason = `hit estimated USD cap ($${maxUsd})`;
      break;
    }

    if (lastCheck.status === 0) {
      result = 'success';
      stopReason = 'checks passed';
      break;
    }

    const failingCheck = classifyFailingCheck(`${lastCheck.stdout}\n${lastCheck.stderr}`);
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
      lastResult: 'fail'
    });
    if (decision.action === 'escalate') {
      result = 'escalated';
      escalateReason = `${decision.reason}: ${failingCheck}`;
      stopReason = escalateReason;
      if (!dryRun && commentTarget) {
        const bodyMd = [
          `## agent-build escalation`,
          '',
          `Stopped after ${consecutiveSameCheck} consecutive failures on \`${failingCheck}\`.`,
          '',
          `- Ticket: \`${ticket}\``,
          `- Iterations: ${iterationsRun}`,
          `- Estimated USD: $${estimatedUsd.toFixed(4)}`,
          `- Branch: \`${branch}\``,
          '',
          `Pat: take over (Cursor Auto is fine), or re-label after fixing the stuck check.`,
          '',
          '```',
          String(`${lastCheck.stdout}\n${lastCheck.stderr}`).slice(-2500),
          '```'
        ].join('\n');
        gh(['issue', 'comment', commentTarget, '--body', bodyMd], { cwd: repoRoot });
      }
      break;
    }
    if (decision.action === 'stop_cap') {
      result = 'capped';
      stopReason = decision.reason;
      break;
    }
  }

  if (result === 'success' && !skipPr) {
    const hasDiff = run('git', ['diff', '--quiet', 'origin/dev...HEAD'], { cwd: repoRoot });
    // diff --quiet exits 1 when there is a diff
    const unpushed = run('git', ['log', '--oneline', 'origin/dev..HEAD'], { cwd: repoRoot });
    if (hasDiff.status === 0 && !unpushed.stdout.trim()) {
      result = 'failed';
      stopReason = 'checks passed but there is no commit difference from origin/dev';
    } else {
      const push = run('git', ['push', '-u', 'origin', `HEAD:refs/heads/${branch}`], {
        cwd: repoRoot
      });
      if (push.status !== 0) {
        result = 'error';
        stopReason = `git push failed: ${push.stderr || push.stdout}`;
      } else {
        const prBody = [
          `## Summary`,
          `- Agent-build Ralph loop for \`${ticket}\`: ${title}`,
          `- Iterations: ${iterationsRun}`,
          `- Tokens in/out: ${tokens.input} / ${tokens.output + tokens.reasoning}`,
          `- Estimated USD: $${estimatedUsd.toFixed(4)} (DeepSeek Flash peak rate card; see run artifact)`,
          '',
          `Fixes ${ticket}`,
          '',
          `## Test plan`,
          `- [ ] \`npm run verify\``,
          `- [ ] \`npm run build\``,
          `- [ ] Review agent-build summary artifact on the workflow run`
        ].join('\n');
        const created = gh(
          [
            'pr',
            'create',
            '--base',
            'dev',
            '--head',
            branch,
            '--title',
            `${ticket}: ${title}`.slice(0, 120),
            '--body',
            prBody
          ],
          { cwd: repoRoot }
        );
        const urlMatch = `${created.stdout}\n${created.stderr}`.match(
          /https:\/\/github\.com\/[^\s]+\/pull\/\d+/
        );
        prUrl = urlMatch ? urlMatch[0] : null;
        if (created.status !== 0 || !prUrl) {
          result = 'error';
          stopReason = `gh pr create failed: ${created.stderr || created.stdout}`;
        } else {
          gh(['pr', 'edit', prUrl, '--add-label', 'automerge'], { cwd: repoRoot });
        }
      }
    }
  }

  const summary = writeSummary();
  if (result !== 'success') {
    const code = result === 'escalated' || result === 'capped' ? 2 : 1;
    const err = new Error(stopReason || result);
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
