import type { Request, RequestHandler } from 'express';
import { ipKeyGenerator, MemoryStore, rateLimit } from 'express-rate-limit';

const minute = 60_000;
function clientIp(req: Request) {
  return ipKeyGenerator(
    (req.app.get('trust proxy') && req.get('fly-client-ip')) || req.socket.remoteAddress || 'unknown'
  );
}

// Keep active counters under pressure. New identities share an overflow bucket.
class BoundedStore extends MemoryStore {
  override increment(key: string) {
    if (
      this.current.size + this.previous.size >= 10_000 &&
      !this.current.has(key) &&
      !this.previous.has(key)
    ) {
      return super.increment(key.startsWith('caller:') ? 'overflow-caller' : 'overflow');
    }
    return super.increment(key);
  }
}

const message = { error: 'too_many_requests' };
export function oauthLimit(limit: number) {
  return rateLimit({ windowMs: minute, limit, keyGenerator: clientIp, message, store: new BoundedStore() });
}

export function workLimit(callerLimit = 10, ipLimit = 30) {
  const store = new BoundedStore();
  store.windowMs = minute;
  // Rotate lazily so app instances don't need a background timer.
  let rotateAt = Date.now() + minute;
  async function check(req: Request, caller: string) {
    const now = Date.now();
    if (now >= rotateAt) {
      store.previous = now >= rotateAt + minute ? new Map() : store.current;
      store.current = new Map();
      rotateAt = now + minute;
    }
    const counts = await Promise.all([
      store.increment(`ip:${clientIp(req)}`),
      store.increment(`caller:${caller}`)
    ]);
    const reset = Math.max(
      counts[0].totalHits > ipLimit ? (counts[0].resetTime?.getTime() ?? now + minute) : 0,
      counts[1].totalHits > callerLimit ? (counts[1].resetTime?.getTime() ?? now + minute) : 0
    );
    return reset ? Math.max(1, Math.ceil((reset - now) / 1000)) : 0;
  }
  async function reject(req: Request, res: import('express').Response, caller: string) {
    const retry = await check(req, caller);
    if (!retry) return false;
    req.resume();
    res.status(429).set('Retry-After', String(retry)).json(message);
    return true;
  }
  function middleware(identity: (req: Request) => string | undefined): RequestHandler {
    return async (req, res, next) => {
      if (!(await reject(req, res, identity(req) ?? clientIp(req)))) next();
    };
  }
  return { check, middleware, reject };
}
