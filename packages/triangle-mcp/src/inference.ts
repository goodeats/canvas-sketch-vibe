import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { DEFAULT_DB_PATH } from '@canvas-sketch-vibe/triangle-core/store';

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

export function inference(routing: Routing = {}) {
  const env = process.env;
  const direct = env.DEEPSEEK_API_KEY?.trim();
  const hf = (env.HF_ROUTING_ENABLED === 'true' || routing.ownerDemo) && env.HF_TOKEN?.trim();
  if (!direct && !hf) return undefined;
  const session = routing.sessionId || randomUUID();
  return async (messages: unknown, signal?: AbortSignal) => {
    signal?.throwIfAborted();
    const timeout = AbortSignal.timeout(45000);
    const requestSignal = signal ? AbortSignal.any([signal, timeout]) : timeout;
    const send = (
      base: string,
      key: string,
      model: string,
      tokens: number,
      headers: Record<string, string> = {}
    ) =>
      fetch(`${base}/chat/completions`, {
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
    if (hf) {
      const cap = limit(env.HF_DAILY_REQUEST_CAP, 100, 1000);
      const tokens = limit(env.HF_MAX_TOKENS, 8192, 8192);
      try {
        if (cap && tokens && reserve('hf', cap)) {
          const response = await send(
            'https://router.huggingface.co/v1',
            hf,
            env.HF_MODEL?.trim() || 'Qwen/Qwen2.5-72B-Instruct:cheapest',
            tokens,
            { 'X-HF-Session-Id': session }
          );
          if (response.ok || !direct) return response;
          await response.body?.cancel();
        } else if (!direct) return new Response(null, { status: 429 });
      } catch (error) {
        requestSignal.throwIfAborted();
        if (!direct) throw error;
      }
    }
    if (!direct) throw new Error('Missing inference provider');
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
      const response = await send(
        'https://api.deepseek.com',
        direct,
        env.DEEPSEEK_MODEL?.trim() || 'deepseek-chat',
        tokens
      );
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
}
