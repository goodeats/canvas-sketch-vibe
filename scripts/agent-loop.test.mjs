import { describe, expect, it } from 'vitest';
import {
  buildAgentPrompt,
  classifyFailingCheck,
  decideLoopAction,
  estimateUsdFromTokens,
  formatJobSummaryMarkdown,
  parseOpenCodeJsonl,
  ticketSlugFrom
} from './agent-loop.mjs';

describe('estimateUsdFromTokens', () => {
  it('prices peak Flash cache-miss input and output conservatively', () => {
    // 1M input miss + 1M output → $0.30 + $1.20 = $1.50
    expect(
      estimateUsdFromTokens({
        input: 1_000_000,
        output: 1_000_000,
        reasoning: 0,
        cache: { read: 0, write: 0 }
      })
    ).toBe(1.5);
  });

  it('bills reasoning at the output rate and cache reads at the hit rate', () => {
    const usd = estimateUsdFromTokens({
      input: 0,
      output: 500_000,
      reasoning: 500_000,
      cache: { read: 1_000_000, write: 0 }
    });
    // output+reasoning = 1M * 1.20; cache read = 1M * 0.006
    expect(usd).toBe(1.206);
  });
});

describe('parseOpenCodeJsonl', () => {
  it('sums step_finish tokens and prefers reported cost', () => {
    const jsonl = [
      JSON.stringify({
        type: 'step_finish',
        part: {
          tokens: { input: 100, output: 20, reasoning: 5, cache: { read: 10, write: 0 } },
          cost: 0.01
        }
      }),
      JSON.stringify({
        type: 'step-finish',
        tokens: { input: 50, output: 10, reasoning: 0, cache: { read: 0, write: 2 } },
        cost: 0.02
      }),
      JSON.stringify({ type: 'text', part: { text: 'done' } })
    ].join('\n');
    const parsed = parseOpenCodeJsonl(jsonl);
    expect(parsed.tokens).toEqual({
      input: 150,
      output: 30,
      reasoning: 5,
      cache: { read: 10, write: 2 }
    });
    expect(parsed.estimatedUsd).toBe(0.03);
    expect(parsed.reportedCost).toBe(0.03);
    expect(parsed.lastText).toBe('done');
  });

  it('falls back to the peak rate card when cost is absent', () => {
    const jsonl = JSON.stringify({
      type: 'step_finish',
      part: { tokens: { input: 1_000_000, output: 0, reasoning: 0, cache: { read: 0, write: 0 } } }
    });
    expect(parseOpenCodeJsonl(jsonl).estimatedUsd).toBe(0.3);
  });
});

describe('classifyFailingCheck', () => {
  it('detects common verify stages', () => {
    expect(classifyFailingCheck('npm run typecheck\nerror TS2304')).toBe('typecheck');
    expect(classifyFailingCheck('biome ci .\nlint failed')).toBe('lint');
    expect(classifyFailingCheck('react-router build failed')).toBe('build');
  });
});

describe('decideLoopAction', () => {
  it('continues while under caps', () => {
    expect(
      decideLoopAction({
        iteration: 1,
        estimatedUsd: 0.5,
        consecutiveSameCheck: 1,
        lastResult: 'fail'
      }).action
    ).toBe('continue');
  });

  it('escalates after two consecutive same-check failures', () => {
    expect(
      decideLoopAction({
        iteration: 3,
        estimatedUsd: 0.5,
        consecutiveSameCheck: 2,
        lastResult: 'fail'
      }).action
    ).toBe('escalate');
  });

  it('stops on iteration and USD caps', () => {
    expect(
      decideLoopAction({
        iteration: 8,
        estimatedUsd: 0.1,
        consecutiveSameCheck: 1,
        lastResult: 'fail'
      }).action
    ).toBe('stop_cap');
    expect(
      decideLoopAction({
        iteration: 2,
        estimatedUsd: 2,
        consecutiveSameCheck: 1,
        lastResult: 'fail'
      }).action
    ).toBe('stop_cap');
  });

  it('reports success when checks passed', () => {
    expect(
      decideLoopAction({
        iteration: 1,
        estimatedUsd: 0.2,
        consecutiveSameCheck: 0,
        lastResult: 'pass'
      }).action
    ).toBe('success');
  });
});

describe('ticketSlugFrom', () => {
  it('prefers PAT- ids from the title', () => {
    expect(ticketSlugFrom('Fix PAT-139 hosted base.rollId', 12)).toBe('PAT-139');
    expect(ticketSlugFrom('no id here', 42)).toBe('issue-42');
  });
});

describe('buildAgentPrompt', () => {
  it('includes ticket text, AGENTS.md, and failure feedback', () => {
    const prompt = buildAgentPrompt({
      ticket: 'PAT-139',
      title: 'Hosted base.rollId',
      body: 'Resolve roll ids on the host.',
      agentsMd: 'Never loosen a failing check.',
      failureFeedback: 'typecheck failed',
      iteration: 2,
      maxIterations: 8
    });
    expect(prompt).toContain('PAT-139');
    expect(prompt).toContain('Never loosen a failing check.');
    expect(prompt).toContain('typecheck failed');
    expect(prompt).toContain('iteration 2 of 8');
  });
});

describe('formatJobSummaryMarkdown', () => {
  it('renders the fields the workflow posts to the job summary', () => {
    const md = formatJobSummaryMarkdown({
      ticket: 'PAT-139',
      result: 'success',
      iterations: 2,
      tokens: { input: 10, output: 4, reasoning: 1 },
      estimatedUsd: 0.0123,
      branch: 'agent/PAT-139',
      prUrl: 'https://github.com/goodeats/canvas-sketch-vibe/pull/1'
    });
    expect(md).toContain('PAT-139');
    expect(md).toContain('$0.0123');
    expect(md).toContain('Tokens out:** 5');
  });
});
