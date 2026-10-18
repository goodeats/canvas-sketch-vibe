import assert from 'node:assert/strict';
import { test } from 'vitest';
import {
  buildCreditsSummary,
  HF_FREE_MONTHLY_CREDITS_USD,
  HF_PRO_MONTHLY_CREDITS_USD,
  resolveMonthlyAllowanceUsd,
  sumInferenceUsageMicroUsd
} from './credits.js';

test('resolveMonthlyAllowanceUsd returns free and pro allowances', () => {
  assert.equal(resolveMonthlyAllowanceUsd(false), HF_FREE_MONTHLY_CREDITS_USD);
  assert.equal(resolveMonthlyAllowanceUsd(true), HF_PRO_MONTHLY_CREDITS_USD);
});

test('sumInferenceUsageMicroUsd prefers inference-tagged line items', () => {
  const total = sumInferenceUsageMicroUsd({
    usage: {
      storage: [{ product: 'storage', totalCostMicroUSD: 500_000 }],
      'inference-providers': [{ product: 'inference-providers', totalCostMicroUSD: 25_000 }]
    }
  });

  assert.equal(total, 25_000);
});

test('sumInferenceUsageMicroUsd falls back to all usage when no inference items exist', () => {
  const total = sumInferenceUsageMicroUsd({
    usage: {
      misc: [{ product: 'misc', totalCostMicroUSD: 12_000 }]
    }
  });

  assert.equal(total, 12_000);
});

test('buildCreditsSummary computes remaining included credits', () => {
  const summary = buildCreditsSummary({
    isPro: false,
    usage: {
      usage: {
        'inference-providers': [{ product: 'inference-providers', totalCostMicroUSD: 30_000 }]
      },
      period: {
        periodStart: '2026-06-01T00:00:00.000Z',
        periodEnd: '2026-07-01T00:00:00.000Z'
      }
    }
  });

  assert.equal(summary.monthlyAllowanceUsd, 0.1);
  assert.equal(summary.usedUsd, 0.03);
  assert.equal(summary.remainingUsd, 0.07);
  assert.equal(summary.percentUsed, 30);
  assert.equal(summary.period?.start, '2026-06-01T00:00:00.000Z');
});
