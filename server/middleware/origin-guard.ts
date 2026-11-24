import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { checkMutatingOrigin, type OriginConfig, sanitizeLoggedOrigin } from '../auth/origins.js';

const safeMethods = new Set(['GET', 'HEAD', 'OPTIONS']);

function isExemptPath(path: string): boolean {
  return path === '/mcp' || path.startsWith('/mcp/') || path === '/healthz' || path === '/hooks/sentry';
}

function logBlocked(request: Request, reason: string): void {
  const origin = sanitizeLoggedOrigin(request.get('origin'));
  const refererOrigin = sanitizeLoggedOrigin(request.get('referer'));
  console.warn(
    JSON.stringify({
      msg: 'origin-guard',
      event: 'blocked',
      reason,
      method: request.method,
      path: request.path,
      ...(origin ? { origin } : {}),
      ...(refererOrigin ? { refererOrigin } : {}),
      secFetchSite: request.get('sec-fetch-site')
    })
  );
}

function sendBlocked(request: Request, response: Response, reason: string): void {
  logBlocked(request, reason);
  const wantsHtml = request.accepts(['html', 'json']) === 'html';
  if (wantsHtml) {
    response.status(403).type('html').send('Forbidden.');
    return;
  }
  response.status(403).json({ error: 'Cross-origin request blocked' });
}

/** Browser mutations only. GET/HEAD/OPTIONS, POST /mcp, and /healthz skip this check. */
export function originGuard(config: OriginConfig): RequestHandler {
  return (request: Request, response: Response, next: NextFunction) => {
    if (safeMethods.has(request.method) || isExemptPath(request.path)) {
      next();
      return;
    }
    const result = checkMutatingOrigin(
      {
        origin: request.get('origin'),
        referer: request.get('referer'),
        secFetchSite: request.get('sec-fetch-site')
      },
      config
    );
    if (!result.ok) {
      sendBlocked(request, response, result.reason);
      return;
    }
    next();
  };
}
