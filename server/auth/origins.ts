export const PRODUCTION_ORIGIN = 'https://traingles.com';
export const STAGING_ORIGIN = 'https://staging.traingles.com';
export const HOSTED_ORIGINS = [PRODUCTION_ORIGIN, STAGING_ORIGIN] as const;

export type OriginConfig = {
  appOrigin: string;
  allowedOrigins: ReadonlySet<string>;
  isProduction: boolean;
};

export type OriginCheckReason = 'cross_site' | 'origin_mismatch' | 'origin_missing';

export function parseOrigin(value: string): string | undefined {
  try {
    const origin = new URL(value).origin;
    return origin === 'null' ? undefined : origin;
  } catch {
    return undefined;
  }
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
    allowedOrigins: new Set<string>([...HOSTED_ORIGINS, appOrigin]),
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

  const originHeader = headers.origin?.trim();
  if (originHeader === 'null') return { ok: false, reason: 'origin_mismatch' };

  const claimed = originHeader
    ? parseOrigin(originHeader)
    : headers.referer?.trim()
      ? parseOrigin(headers.referer)
      : undefined;

  if (claimed) {
    if (!originIsAllowed(claimed, config)) return { ok: false, reason: 'origin_mismatch' };
    return { ok: true };
  }

  if (config.isProduction) return { ok: false, reason: 'origin_missing' };
  return { ok: true };
}
