import type { ImageGenerationProviderId } from './constants.js';

/** Monthly Inference Providers credits (USD). See HF pricing docs. */
export const HF_FREE_MONTHLY_CREDITS_USD = 0.1;
export const HF_PRO_MONTHLY_CREDITS_USD = 2;

export const HF_BILLING_SETTINGS_URL = 'https://huggingface.co/settings/billing';
export const HF_INFERENCE_PROVIDERS_SETTINGS_URL =
  'https://huggingface.co/settings/inference-providers/overview';
export const HF_CREDITS_PRICING_DOCS_URL =
  'https://huggingface.co/docs/inference-providers/pricing';

/**
 * Pre-select both permissions needed by this app when creating a fine-grained token.
 * Agents: keep this URL in sync with `.env.example` and server provider comments.
 */
export const HF_FINE_GRAINED_TOKEN_URL =
  'https://huggingface.co/settings/tokens/new?tokenType=fineGrained&userPermissions=billing.read,inference.serverless.write';

export type GenerationCreditsStatus =
  | 'available'
  | 'permission_required'
  | 'not_configured'
  | 'unavailable';

export interface GenerationCreditsAccount {
  username: string;
  isPro: boolean;
}

export interface GenerationCreditsPeriod {
  start: string;
  end: string;
}

export interface GenerationCreditsLinks {
  billing: string;
  inferenceProviders: string;
  tokenSettings: string;
  docs: string;
}

export interface GenerationCreditsResponse {
  providerId: ImageGenerationProviderId;
  status: GenerationCreditsStatus;
  account?: GenerationCreditsAccount;
  period?: GenerationCreditsPeriod;
  /** Included monthly allowance for the account tier (USD). */
  monthlyAllowanceUsd?: number;
  /** Inference Providers spend in the current billing period (USD). */
  usedUsd?: number;
  /** Estimated remaining included credits (USD), floored at zero. */
  remainingUsd?: number;
  /** 0–100 when allowance and usage are known. */
  percentUsed?: number;
  /** Human-readable hint when status !== 'available'. */
  message?: string;
  links: GenerationCreditsLinks;
  fetchedAt: string;
}

export interface HuggingFaceBillingUsageLineItem {
  entityId?: string;
  label?: string | null;
  product?: string;
  quantity?: number;
  totalCostMicroUSD?: number;
  freeGrant?: boolean;
  productPrettyName?: string;
}

export interface HuggingFaceBillingUsagePayload {
  usage?: Record<string, HuggingFaceBillingUsageLineItem[]>;
  period?: {
    periodStart?: string;
    periodEnd?: string;
  };
}

const INFERENCE_PRODUCT_PATTERN = /inference|serverless|provider/i;

export function resolveMonthlyAllowanceUsd(isPro: boolean): number {
  return isPro ? HF_PRO_MONTHLY_CREDITS_USD : HF_FREE_MONTHLY_CREDITS_USD;
}

function microUsdToUsd(microUsd: number): number {
  return microUsd / 1_000_000;
}

function roundUsd(value: number): number {
  return Math.round(value * 10_000) / 10_000;
}

/** Sum inference-related spend from a HF billing usage payload. */
export function sumInferenceUsageMicroUsd(payload: HuggingFaceBillingUsagePayload): number {
  const usage = payload.usage ?? {};
  let inferenceMicroUsd = 0;
  let totalMicroUsd = 0;

  for (const [category, lineItems] of Object.entries(usage)) {
    for (const item of lineItems) {
      const cost = item.totalCostMicroUSD ?? 0;
      if (cost <= 0) {
        continue;
      }

      totalMicroUsd += cost;

      const product = item.product ?? '';
      if (INFERENCE_PRODUCT_PATTERN.test(category) || INFERENCE_PRODUCT_PATTERN.test(product)) {
        inferenceMicroUsd += cost;
      }
    }
  }

  return inferenceMicroUsd > 0 ? inferenceMicroUsd : totalMicroUsd;
}

export function buildCreditsSummary(input: {
  isPro: boolean;
  usage: HuggingFaceBillingUsagePayload;
}): Pick<
  GenerationCreditsResponse,
  'monthlyAllowanceUsd' | 'usedUsd' | 'remainingUsd' | 'percentUsed' | 'period'
> {
  const monthlyAllowanceUsd = resolveMonthlyAllowanceUsd(input.isPro);
  const usedUsd = roundUsd(microUsdToUsd(sumInferenceUsageMicroUsd(input.usage)));
  const remainingUsd = roundUsd(Math.max(0, monthlyAllowanceUsd - usedUsd));
  const percentUsed =
    monthlyAllowanceUsd > 0
      ? Math.min(100, Math.round((usedUsd / monthlyAllowanceUsd) * 100))
      : undefined;

  const period =
    input.usage.period?.periodStart && input.usage.period?.periodEnd
      ? {
          start: input.usage.period.periodStart,
          end: input.usage.period.periodEnd
        }
      : undefined;

  return {
    monthlyAllowanceUsd,
    usedUsd,
    remainingUsd,
    percentUsed,
    period
  };
}

export function defaultGenerationCreditsLinks(): GenerationCreditsLinks {
  return {
    billing: HF_BILLING_SETTINGS_URL,
    inferenceProviders: HF_INFERENCE_PROVIDERS_SETTINGS_URL,
    tokenSettings: HF_FINE_GRAINED_TOKEN_URL,
    docs: HF_CREDITS_PRICING_DOCS_URL
  };
}
