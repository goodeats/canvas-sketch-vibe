import type { RequestHandler } from 'express';

/** Paths Express owns. Vite middleware in the combined server must skip these. */
export const expressOwned =
  /^\/(?:api|login|logout|logout-everywhere|auth|healthz|mcp|r|s|sentry-config|debug-sentry|hooks\/sentry)(?:\/|$)|^\/sketches\/assets(?:\/|$)/;

export function skipExpressPaths(handler: RequestHandler): RequestHandler {
  return (request, response, next) => {
    if (expressOwned.test(request.path)) {
      next();
      return;
    }
    handler(request, response, next);
  };
}
