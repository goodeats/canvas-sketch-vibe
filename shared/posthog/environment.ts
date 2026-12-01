export type EnvMap = Record<string, string | undefined>;

export type DeployEnvironment = 'production' | 'staging' | 'development';

const knownEnvironments = new Set<string>(['production', 'staging', 'development']);

/**
 * Resolve the deploy environment for PostHog (and shared filters).
 * Same Fly-app rules as Sentry, plus an optional hostname fallback for the browser
 * (staging and production share one Docker image, so the client cannot rely on
 * build-time `FLY_APP_NAME`).
 */
export function posthogEnvironment(env: EnvMap, options?: { hostname?: string }): DeployEnvironment {
  const explicit = env.VITE_PUBLIC_POSTHOG_ENVIRONMENT?.trim() || env.POSTHOG_ENVIRONMENT?.trim() || '';
  if (knownEnvironments.has(explicit)) {
    return explicit as DeployEnvironment;
  }

  const app = env.FLY_APP_NAME?.trim() ?? '';
  if (app.endsWith('-staging')) return 'staging';
  if (app) return 'production';

  const hostname = (options?.hostname ?? '').trim().toLowerCase();
  if (hostname === 'staging.traingles.com') return 'staging';
  if (hostname === 'traingles.com' || hostname === 'www.traingles.com') return 'production';

  return 'development';
}

export type PostHogClientConfig =
  | { ok: true; token: string; host: string; environment: DeployEnvironment }
  | { ok: false; missing: 'token' | 'host'; environment: DeployEnvironment };

/** Pure config for `posthog-js` init + `register({ environment })`. */
export function resolvePostHogClientConfig(
  env: EnvMap,
  options?: { hostname?: string }
): PostHogClientConfig {
  const environment = posthogEnvironment(env, options);
  const token = env.VITE_PUBLIC_POSTHOG_PROJECT_TOKEN?.trim() ?? '';
  const host = env.VITE_PUBLIC_POSTHOG_HOST?.trim() ?? '';
  if (!token) return { ok: false, missing: 'token', environment };
  if (!host) return { ok: false, missing: 'host', environment };
  return { ok: true, token, host, environment };
}
