import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { DEFAULT_DB_PATH } from '@canvas-sketch-vibe/triangle-core/store';

import { captureServerEvent } from '../../../server/posthog.js';

function price(value: unknown) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : undefined;
}

async function usageFields(response: Response, provider: string) {
  try {
    const { usage } = (await response.clone().json()) as { usage?: Record<string, unknown> };
    const prompt = usage?.prompt_tokens;
    const completion = usage?.completion_tokens;
    const prefix = provider === 'deepseek' ? 'DEEPSEEK' : 'HF';
    const input = price(Number(process.env[`${prefix}_INPUT_USD_PER_MILLION`]?.trim() || undefined));
    const output = price(Number(process.env[`${prefix}_OUTPUT_USD_PER_MILLION`]?.trim() || undefined));
    const fields: Record<string, number> = {};
    if (typeof prompt === 'number' && Number.isSafeInteger(prompt) && prompt >= 0)
      fields.prompt_tokens = prompt;
    if (typeof completion === 'number' && Number.isSafeInteger(completion) && completion >= 0)
      fields.completion_tokens = completion;
    const cost =
      price(usage?.cost) ??
      (fields.prompt_tokens !== undefined &&
      fields.completion_tokens !== undefined &&
      input !== undefined &&
      output !== undefined
        ? price((fields.prompt_tokens * input + fields.completion_tokens * output) / 1e6)
        : undefined);
    if (cost !== undefined) fields.estimated_usd = cost;
    return fields;
  } catch {
    return {};
  }
}

export interface Routing {
  sessionId?: string;
  ownerDemo?: boolean;
}

function limit(value: string | undefined, fallback: number, ceiling: number) {
  const n = value === undefined ? fallback : Number(value);
  return Number.isSafeInteger(n) && n > 0 ? Math.min(n, ceiling) : 0;
}

// Count attempts before dispatch, including failures and validation retries.
// One atomic conditional insert shares the cap across workers and restarts.
function reserve(provider: 'hf' | 'deepseek', cap: number) {
  const path = `${process.env.ART_DB_PATH ?? DEFAULT_DB_PATH}.${provider}.sqlite`;
  mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  try {
    db.exec('PRAGMA busy_timeout = 5000');
    db.exec('CREATE TABLE IF NOT EXISTS requests (at INTEGER NOT NULL)');
    const now = Date.now();
    db.prepare('DELETE FROM requests WHERE at <= ?').run(now - 86400000);
    return (
      db.prepare('INSERT INTO requests SELECT ? WHERE (SELECT count(*) FROM requests) < ?').run(now, cap)
        .changes === 1
    );
  } finally {
    db.close();
  }
}

let activeDeepSeek = 0;
export class DeepSeekLimit extends Response {
  constructor(readonly message: string) {
    super(message, { status: 429 });
  }
}

export function inference(
  routing: Routing = {},
  tool: 'draft_recipe' | 'tweak_recipe' | 'web' | 'cli' = 'draft_recipe'
) {
  const env = process.env;
  const direct = env.DEEPSEEK_API_KEY?.trim();
  const hf = (env.HF_ROUTING_ENABLED === 'true' || routing.ownerDemo) && env.HF_TOKEN?.trim();
  if (!direct && !hf) return undefined;
  const session = routing.sessionId || randomUUID();
  return async (messages: unknown, signal?: AbortSignal) => {
    const started = Date.now();
    const hfModel = env.HF_MODEL?.trim() || 'Qwen/Qwen2.5-72B-Instruct:cheapest';
    const directModel = env.DEEPSEEK_MODEL?.trim() || 'deepseek-chat';
    let provider = hf ? 'huggingface' : 'deepseek';
    let attempts = 0;
    let fallback = 'none';
    const run = async () => {
      signal?.throwIfAborted();
      const timeout = AbortSignal.timeout(45000);
      const requestSignal = signal ? AbortSignal.any([signal, timeout]) : timeout;
      const send = (
        base: string,
        key: string,
        model: string,
        tokens: number,
        headers: Record<string, string> = {}
      ) => {
        attempts++;
        return fetch(`${base}/chat/completions`, {
          method: 'POST',
          redirect: 'error',
          headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', ...headers },
          signal: requestSignal,
          body: JSON.stringify({
            model,
            messages,
            response_format: { type: 'json_object' },
            max_tokens: tokens
          })
        });
      };
      if (hf) {
        const cap = limit(env.HF_DAILY_REQUEST_CAP, 100, 1000);
        const tokens = limit(env.HF_MAX_TOKENS, 8192, 8192);
        try {
          if (cap && tokens && reserve('hf', cap)) {
            const response = await send('https://router.huggingface.co/v1', hf, hfModel, tokens, {
              'X-HF-Session-Id': session
            });
            if (response.ok || !direct) return response;
            fallback = `hf_http_${response.status}`;
            await response.body?.cancel();
          } else {
            if (!direct) return new Response(null, { status: 429 });
            fallback = 'hf_limit';
          }
        } catch (error) {
          requestSignal.throwIfAborted();
          if (!direct) throw error;
          fallback = 'hf_error';
        }
      }
      if (!direct) throw new Error('Missing inference provider');
      provider = 'deepseek';
      const concurrency = limit(env.DEEPSEEK_CONCURRENCY_CAP, 2, 10);
      const cap = limit(env.DEEPSEEK_DAILY_REQUEST_CAP, 100, 1000);
      const tokens = limit(env.DEEPSEEK_MAX_TOKENS, 4096, 8192);
      if (!tokens || !cap || !concurrency) return new DeepSeekLimit('DeepSeek is disabled by server limits.');
      if (activeDeepSeek >= concurrency)
        return new DeepSeekLimit('DeepSeek concurrency limit reached. Retry shortly.');
      requestSignal.throwIfAborted();
      if (!reserve('deepseek', cap))
        return new DeepSeekLimit('DeepSeek daily request limit reached. Retry later.');
      activeDeepSeek++;
      try {
        const response = await send('https://api.deepseek.com', direct, directModel, tokens);
        if (!response.ok) {
          await response.body?.cancel();
          return response;
        }
        // Keep the slot until the non-streaming completion has fully arrived.
        return new Response(await response.arrayBuffer(), { status: response.status });
      } finally {
        activeDeepSeek--;
      }
    };

    let response: Response | undefined;
    try {
      response = await run();
      return response;
    } finally {
      const usage = response?.ok ? await usageFields(response, provider) : {};
      const properties = {
        tool,
        provider,
        model: provider === 'deepseek' ? directModel : hfModel,
        attempts,
        latency_ms: Date.now() - started,
        status: response?.status ?? 0,
        fallback_reason: fallback,
        demo_override: Boolean(hf && routing.ownerDemo && env.HF_ROUTING_ENABLED !== 'true'),
        ...usage
      };
      const event = 'inference_call';
      console.error(JSON.stringify({ event, ...properties }));
      captureServerEvent({ event, distinctId: 'inference-router', properties });
    }
  };
}
