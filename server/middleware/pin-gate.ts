import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import cookieSession from 'cookie-session';
import express, { type Request, type Response, Router } from 'express';
import { type RateLimitInfo, rateLimit } from 'express-rate-limit';
import { pinLoginPageHeaders, renderPinLoginPage } from '../pin-login-page.js';

const minute = 60_000;
const digest = (value: string) => createHash('sha256').update(value).digest();

function safeNext(value: unknown): string {
  if (typeof value !== 'string' || !value.startsWith('/')) return '/';
  if (value.startsWith('//') || value.startsWith('/\\') || value.startsWith('/login')) return '/';
  return value;
}

export function pinGate(options: {
  pin: string;
  sessionSecret: string;
  secureCookies: boolean;
  appName: string;
}): Router {
  const { pin, sessionSecret, secureCookies, appName } = options;
  const expectedPin = digest(pin);
  // Stored in the cookie so changing ACCESS_PIN signs everyone out.
  const pinVersion = createHmac('sha256', sessionSecret)
    .update(`pin:${pin}`)
    .digest('base64url')
    .slice(0, 16);
  const router = Router();

  const page = (response: Response, status: number, next: string, message?: string, locked?: boolean) => {
    response
      .status(status)
      .set(pinLoginPageHeaders)
      .type('html')
      .send(renderPinLoginPage({ appName, next, pinLength: pin.length, message, locked }));
  };

  const lockedOut = (request: Request, response: Response, _next: unknown, limit: { windowMs: number }) => {
    console.warn(`pin-gate: login locked (${request.ip})`);
    const minutes = Math.ceil(limit.windowMs / minute);
    const wait = minutes >= 60 ? `${Math.round(minutes / 60)} h` : `${minutes} min`;
    page(response, 429, safeNext(request.body?.next), `Too many wrong PINs. Try again within ${wait}.`, true);
  };

  // A 4-digit PIN is only safe with lockouts: per client, plus global caps that stop distributed guessing.
  // Counts reset when the machine restarts; failures are logged for `fly logs`.
  const limiters = [
    rateLimit({ windowMs: 15 * minute, limit: 5, skipSuccessfulRequests: true, handler: lockedOut }),
    rateLimit({
      windowMs: 60 * minute,
      limit: 10,
      skipSuccessfulRequests: true,
      keyGenerator: () => 'all-clients',
      requestPropertyName: 'rateLimitHour',
      handler: lockedOut
    }),
    rateLimit({
      windowMs: 24 * 60 * minute,
      limit: 30,
      skipSuccessfulRequests: true,
      keyGenerator: () => 'all-clients',
      requestPropertyName: 'rateLimitDay',
      handler: lockedOut
    })
  ];

  router.use(
    cookieSession({
      name: 'csv_session',
      keys: [sessionSecret],
      maxAge: 30 * 24 * 60 * minute,
      httpOnly: true,
      sameSite: 'lax',
      secure: secureCookies
    })
  );

  const isSignedIn = (request: Request) => request.session?.pin === pinVersion;

  router.get('/login', (request, response) => {
    const next = safeNext(request.query.next);
    if (isSignedIn(request)) {
      response.redirect(303, next);
      return;
    }
    page(response, 200, next);
  });

  router.post(
    '/login',
    express.urlencoded({ extended: false, limit: '2kb' }),
    express.json({ limit: '2kb' }),
    ...limiters,
    (request, response) => {
      const next = safeNext(request.body?.next);
      const attempt = typeof request.body?.pin === 'string' ? request.body.pin : '';
      if (timingSafeEqual(digest(attempt), expectedPin)) {
        if (request.session) request.session.pin = pinVersion;
        response.redirect(303, next);
        return;
      }
      console.warn(`pin-gate: wrong PIN (${request.ip})`);
      const remaining = (request as Request & { rateLimit?: RateLimitInfo }).rateLimit?.remaining ?? 5;
      const hint =
        remaining === 0
          ? ' Locked for 15 min.'
          : remaining <= 2
            ? ` ${remaining} ${remaining === 1 ? 'try' : 'tries'} left.`
            : '';
      page(response, 401, next, `Wrong PIN.${hint}`);
    }
  );

  router.post('/logout', (request, response) => {
    request.session = null;
    response.redirect(303, '/login');
  });

  router.use((request, response, next) => {
    if (isSignedIn(request)) {
      next();
      return;
    }
    const wantsPage =
      request.method === 'GET' &&
      !request.path.startsWith('/api/') &&
      request.accepts(['html', 'json']) === 'html';
    if (wantsPage) {
      response.redirect(303, `/login?next=${encodeURIComponent(request.originalUrl)}`);
      return;
    }
    response.status(401).json({ error: 'PIN required', login: '/login' });
  });

  return router;
}
