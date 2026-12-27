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
function reserve(cap: number) {
  const path = `${process.env.ART_DB_PATH ?? DEFAULT_DB_PATH}.hf.sqlite`;
  mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  try {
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
        if (cap && tokens && reserve(cap)) {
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
    return send('https://api.deepseek.com', direct, env.DEEPSEEK_MODEL?.trim() || 'deepseek-chat', 8192);
  };
}
