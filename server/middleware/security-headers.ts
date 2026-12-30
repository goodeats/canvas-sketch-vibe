import type { RequestHandler } from 'express';

const policy = [
  "default-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "frame-ancestors 'none'",
  "script-src 'self' 'unsafe-inline' https://us-assets.i.posthog.com https://eu-assets.i.posthog.com",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "worker-src 'self' blob:",
  "connect-src 'self' https://*.ingest.sentry.io https://*.ingest.us.sentry.io https://*.ingest.de.sentry.io https://us.i.posthog.com https://eu.i.posthog.com https://us-assets.i.posthog.com https://eu-assets.i.posthog.com"
].join('; ');

export const securityHeaders: RequestHandler = (request, response, next) => {
  response.setHeader('X-Content-Type-Options', 'nosniff');
  if (request.secure && !response.hasHeader('Strict-Transport-Security'))
    response.setHeader('Strict-Transport-Security', 'max-age=31536000');
  // React Router appends headers. Wait for its route-specific policy before supplying a default.
  const writeHead = response.writeHead.bind(response);
  response.writeHead = (
    status: number,
    message?: string | Parameters<typeof writeHead>[1],
    headers?: Parameters<typeof writeHead>[1]
  ) => {
    if (!response.hasHeader('Content-Security-Policy')) response.setHeader('Content-Security-Policy', policy);
    return typeof message === 'string' || message === undefined
      ? writeHead(status, message, headers)
      : writeHead(status, message);
  };
  next();
};
