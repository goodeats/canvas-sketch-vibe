/**
 * Hugging Face Inference Providers credit tracking.
 *
 * ## HF_TOKEN permissions (fine-grained token recommended)
 *
 * This app needs TWO user-level permissions on the same token:
 *
 * 1. **Make calls to Inference Providers** (`inference.serverless.write`)
 *    - Required for `POST` image generation via the HF router.
 *    - Without it: generation returns 403.
 *
 * 2. **Read access to your billing usage and know if a payment method is set** (`billing.read`)
 *    - Required for `GET https://huggingface.co/api/settings/billing/usage`.
 *    - Without it: credits endpoint returns `permission_required` (HF responds 403).
 *
 * ## Setup for humans and future agents
 *
 * 1. Open https://huggingface.co/settings/tokens
 * 2. Edit the existing token **or** create a new fine-grained token scoped to your user.
 * 3. Enable both permissions above (User permissions section).
 *    Pre-filled URL: see `HF_FINE_GRAINED_TOKEN_URL` in `shared/generation/credits.ts`
 * 4. Put the token in project-root `.env` as `HF_TOKEN=hf_...`
 * 5. Restart the dev server (`npm run dev`) so Express reloads env vars.
 *
 * ## API notes
 *
 * - Account tier (`isPro`) comes from `GET /api/whoami-v2`.
 * - Spend comes from `GET /api/settings/billing/usage` (current billing period).
 * - Monthly included credits: $0.10 free, $2.00 PRO — see HF Inference Providers pricing docs.
 * - PRO accounts can continue on pay-as-you-go after included credits; free accounts hard-stop at 402.
 */
import {
  buildCreditsSummary,
  defaultGenerationCreditsLinks,
  type GenerationCreditsResponse,
  type HuggingFaceBillingUsagePayload
} from '../../../shared/generation/credits.js';

const HF_WHOAMI_URL = 'https://huggingface.co/api/whoami-v2';
const HF_BILLING_USAGE_URL = 'https://huggingface.co/api/settings/billing/usage';

interface HuggingFaceWhoAmI {
  name?: string;
  isPro?: boolean;
}

function permissionRequiredMessage(): string {
  return (
    'HF_TOKEN is missing billing read permission. Edit the token at Hugging Face Settings → Access Tokens ' +
    'and enable "Read access to your billing usage and know if a payment method is set" (billing.read), ' +
    'in addition to "Make calls to Inference Providers". Then update .env and restart the server.'
  );
}

function resolveApiKey(): string | null {
  const apiKey = process.env.HF_TOKEN?.trim();
  return apiKey || null;
}

async function fetchWhoAmI(apiKey: string): Promise<HuggingFaceWhoAmI> {
  const response = await fetch(HF_WHOAMI_URL, {
    headers: { Authorization: `Bearer ${apiKey}` }
  });

  if (!response.ok) {
    throw new Error(`Hugging Face whoami failed (${response.status}).`);
  }

  return (await response.json()) as HuggingFaceWhoAmI;
}

async function fetchBillingUsage(apiKey: string): Promise<
  | { ok: true; payload: HuggingFaceBillingUsagePayload }
  | { ok: false; status: number }
> {
  const response = await fetch(HF_BILLING_USAGE_URL, {
    headers: { Authorization: `Bearer ${apiKey}` }
  });

  if (response.status === 403) {
    return { ok: false, status: 403 };
  }

  if (!response.ok) {
    throw new Error(`Hugging Face billing usage failed (${response.status}).`);
  }

  return { ok: true, payload: (await response.json()) as HuggingFaceBillingUsagePayload };
}

export async function fetchHuggingFaceCredits(): Promise<GenerationCreditsResponse> {
  const links = defaultGenerationCreditsLinks();
  const fetchedAt = new Date().toISOString();
  const apiKey = resolveApiKey();

  if (!apiKey) {
    return {
      providerId: 'huggingface',
      status: 'not_configured',
      message: 'Set HF_TOKEN in .env to track Hugging Face credits.',
      links,
      fetchedAt
    };
  }

  try {
    const [whoAmI, billingResult] = await Promise.all([
      fetchWhoAmI(apiKey),
      fetchBillingUsage(apiKey)
    ]);

    const account = {
      username: whoAmI.name ?? 'unknown',
      isPro: Boolean(whoAmI.isPro)
    };

    if (!billingResult.ok) {
      return {
        providerId: 'huggingface',
        status: 'permission_required',
        account,
        message: permissionRequiredMessage(),
        links,
        fetchedAt
      };
    }

    const summary = buildCreditsSummary({
      isPro: account.isPro,
      usage: billingResult.payload
    });

    return {
      providerId: 'huggingface',
      status: 'available',
      account,
      ...summary,
      links,
      fetchedAt
    };
  } catch (error) {
    return {
      providerId: 'huggingface',
      status: 'unavailable',
      message: error instanceof Error ? error.message : 'Could not fetch Hugging Face credits.',
      links,
      fetchedAt
    };
  }
}
