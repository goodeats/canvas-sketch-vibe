export type EnvMap = Record<string, string | undefined>;

export type PublicSentryConfig = {
  dsn: string | null;
  environment: string;
  release: string | null;
};

const placeholderReleases = new Set(['', 'dev', 'unknown']);

export function sentryDsn(env: EnvMap): string | undefined {
  const dsn = env.SENTRY_DSN?.trim();
  return dsn || undefined;
}

export function sentryEnvironment(env: EnvMap): string {
  const explicit = env.SENTRY_ENVIRONMENT?.trim();
  if (explicit) return explicit;
  const app = env.FLY_APP_NAME?.trim() ?? '';
  if (app.endsWith('-staging')) return 'staging';
  if (app) return 'production';
  return 'development';
}

export function sentryRelease(env: EnvMap): string | undefined {
  const sha = env.COMMIT_SHA?.trim();
  if (!sha || placeholderReleases.has(sha)) return undefined;
  return sha;
}

export const sentryStagingFlyApp = 'canvas-sketch-vibe-staging';

export function sentryProbeEnabled(env: EnvMap): boolean {
  if (!sentryDsn(env) || !env.SENTRY_PROBE_TOKEN?.trim()) return false;
  const app = env.FLY_APP_NAME?.trim();
  if (app === sentryStagingFlyApp) return true;
  if (app) return false;
  return env.SENTRY_ENVIRONMENT?.trim() === 'staging';
}

export function publicSentryConfig(env: EnvMap): PublicSentryConfig {
  return {
    dsn: sentryDsn(env) ?? null,
    environment: sentryEnvironment(env),
    release: sentryRelease(env) ?? null
  };
}
