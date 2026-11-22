export const PRODUCTION_ORIGIN = 'https://traingles.com';
export const STAGING_ORIGIN = 'https://staging.traingles.com';

export type OriginConfig = {
  appOrigin: string;
  allowedOrigins: ReadonlySet<string>;
  isProduction: boolean;
};

export type OriginCheckReason = 'cross_site' | 'origin_mismatch' | 'origin_missing' | 'origin_invalid';

export function parseOrigin(value: string): string | undefined {
  try {
    const origin = new URL(value).origin;
    return origin === 'null' ? undefined : origin;
  } catch {
    return undefined;
  }
}

/** Origin header must be exactly one `scheme://host[:port]`. Path, query, null, and lists fail. */
export function parseExactOrigin(value: string): string | undefined {
  const trimmed = value.trim();
  if (!trimmed || trimmed === 'null' || /[\s,]/.test(trimmed)) return undefined;
  const origin = parseOrigin(trimmed);
  if (!origin || origin !== trimmed) return undefined;
  return origin;
}

/** Scheme+host(+port). Strips path and query. Undefined when the value is not a URL. */
export function sanitizeLoggedOrigin(value: string | undefined): string | undefined {
  if (!value) return undefined;
  return parseOrigin(value);
}

export function isLoopbackOrigin(origin: string): boolean {
  const parsed = parseOrigin(origin);
  if (!parsed) return false;
  const { hostname } = new URL(parsed);
  return hostname === 'localhost' || hostname === '127.0.0.1';
}

export function canonicalAppOrigin(env: NodeJS.ProcessEnv, isProduction: boolean): string {
  const fromEnv = env.APP_ORIGIN?.trim();
  if (fromEnv) {
    const origin = parseOrigin(fromEnv);
    if (!origin) {
      throw new Error('APP_ORIGIN must be an absolute origin (scheme://host[:port])');
    }
    return origin;
  }
  if (env.FLY_APP_NAME === 'canvas-sketch-vibe-staging') return STAGING_ORIGIN;
  if (env.FLY_APP_NAME === 'canvas-sketch-vibe') return PRODUCTION_ORIGIN;
  if (isProduction) return PRODUCTION_ORIGIN;
  const port = env.PORT?.trim() || '5173';
  return `http://localhost:${port}`;
}

export function readOriginConfig(env: NodeJS.ProcessEnv, isProduction: boolean): OriginConfig {
  const appOrigin = canonicalAppOrigin(env, isProduction);
  return {
    appOrigin,
    allowedOrigins: new Set<string>([appOrigin]),
    isProduction
  };
}

export function callbackUrl(appOrigin: string): string {
  return `${appOrigin}/auth/github/callback`;
}

export function originIsAllowed(origin: string, config: OriginConfig): boolean {
  if (config.allowedOrigins.has(origin)) return true;
  return !config.isProduction && isLoopbackOrigin(origin);
}

export function checkMutatingOrigin(
  headers: { origin?: string; referer?: string; secFetchSite?: string },
  config: OriginConfig
): { ok: true } | { ok: false; reason: OriginCheckReason } {
  const fetchSite = (headers.secFetchSite ?? '').toLowerCase();
  if (fetchSite === 'cross-site') return { ok: false, reason: 'cross_site' };

  if (headers.origin !== undefined) {
    const claimed = parseExactOrigin(headers.origin);
    if (!claimed) {
      // Browsers send the literal string "null" for opaque origins (e.g. no-referrer form POST).
      // Only that case is rescued by Sec-Fetch-Site: same-origin; other junk stays origin_invalid.
      if (fetchSite === 'same-origin' && headers.origin.trim() === 'null') return { ok: true };
      return { ok: false, reason: 'origin_invalid' };
    }
    if (!originIsAllowed(claimed, config)) return { ok: false, reason: 'origin_mismatch' };
    return { ok: true };
  }

  // Origin header absent: same-origin attestation is enough (no Referer needed).
  if (fetchSite === 'same-origin') return { ok: true };

  const referer = headers.referer?.trim();
  if (referer) {
    const claimed = parseOrigin(referer);
    if (!claimed) return { ok: false, reason: 'origin_invalid' };
    if (!originIsAllowed(claimed, config)) return { ok: false, reason: 'origin_mismatch' };
    return { ok: true };
  }

  if (config.isProduction) return { ok: false, reason: 'origin_missing' };
  return { ok: true };
}
