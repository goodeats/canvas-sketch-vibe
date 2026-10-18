import { createHash, timingSafeEqual } from 'node:crypto';
import { parse } from 'basic-auth';
import type { RequestHandler } from 'express';

const digest = (value: string) => createHash('sha256').update(value).digest();

/**
 * Single-owner HTTP Basic auth for hosted deploys (staging and production share one login per app).
 * Digests make the comparison constant-time regardless of input length.
 */
export function basicAuthGate(options: { user: string; password: string; realm: string }): RequestHandler {
  const expectedUser = digest(options.user);
  const expectedPassword = digest(options.password);

  return (request, response, next) => {
    const credentials = parse(request.headers.authorization ?? '');
    const userOk = credentials ? timingSafeEqual(digest(credentials.name), expectedUser) : false;
    const passwordOk = credentials ? timingSafeEqual(digest(credentials.pass), expectedPassword) : false;
    if (userOk && passwordOk) {
      next();
      return;
    }
    response.set('WWW-Authenticate', `Basic realm="${options.realm}", charset="UTF-8"`);
    response.status(401).send('Authentication required');
  };
}
