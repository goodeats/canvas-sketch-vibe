import { expect, it } from 'vitest';
import { summarizeGeometryTrials } from './geometry-trial-summary.js';

it('reports unequal coverage but averages only shared prompts', () => {
  const result = summarizeGeometryTrials([
    { candidate: 'a', promptId: 'x', intentScore: 1, firstTryValid: false, latencyMs: 0, usd: 0 },
    { candidate: 'a', promptId: 'y', intentScore: 5, firstTryValid: true, latencyMs: 40, usd: 0.02 },
    { candidate: 'a', promptId: 'z', intentScore: 5, firstTryValid: true, latencyMs: 500, usd: 1 },
    { candidate: 'b', promptId: 'y', firstTryValid: false, usd: 0 },
    { candidate: 'b', promptId: 'x', intentScore: null, usd: null }
  ]);
  expect(result).toEqual({
    totalPrompts: 3,
    matchedPromptIds: ['x', 'y'],
    candidates: [
      {
        candidate: 'a',
        recordedPrompts: 3,
        intentScore: { count: 2, mean: 3 },
        firstTryValidity: { count: 2, mean: 0.5 },
        latencyMs: { count: 2, mean: 20 },
        usdPerPrompt: { count: 2, mean: 0.01 }
      },
      {
        candidate: 'b',
        recordedPrompts: 2,
        intentScore: { count: 0, mean: null },
        firstTryValidity: { count: 1, mean: 0 },
        latencyMs: { count: 0, mean: null },
        usdPerPrompt: { count: 1, mean: 0 }
      }
    ]
  });
});

it('requires every candidate to have the prompt', () => {
  const result = summarizeGeometryTrials([
    { candidate: 'a', promptId: 'x', intentScore: 4 },
    { candidate: 'b', promptId: 'x' },
    { candidate: 'c', promptId: 'y' }
  ]);
  expect(result.matchedPromptIds).toEqual([]);
  expect(result.candidates[0]?.intentScore.mean).toBeNull();
});

it.each([0, 6, 2.5, NaN])('rejects invalid score %s even on unmatched rows', (intentScore) => {
  expect(() =>
    summarizeGeometryTrials([
      { candidate: 'a', promptId: 'x', intentScore },
      { candidate: 'b', promptId: 'y' }
    ])
  ).toThrow(/intentScore/);
});

it('rejects repeated candidate and prompt pairs', () => {
  const row = { candidate: 'a', promptId: 'x' };
  expect(() => summarizeGeometryTrials([row, { ...row, usd: 0 }])).toThrow(/Duplicate/);
});
