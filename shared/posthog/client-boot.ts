import type { DeployEnvironment, PostHogClientConfig } from './environment.js';

export const MISSING_POSTHOG_TOKEN_MESSAGE =
  'VITE_PUBLIC_POSTHOG_PROJECT_TOKEN (or POSTHOG_API_KEY at build time) is unset; browser analytics are disabled until a project token is configured.';

export type BrowserPostHogBoot =
  | { init: true; token: string; host: string; environment: DeployEnvironment }
  | {
      init: false;
      reason: 'missing-token';
      message: string;
      environment: DeployEnvironment;
    };

/**
 * Decide whether `posthog-js` should init. Missing tokens always skip (never throw),
 * in development and production, so local `npm run dev` hydrates without a token.
 */
export function resolveBrowserPostHogBoot(config: PostHogClientConfig): BrowserPostHogBoot {
  if (!config.ok) {
    return {
      init: false,
      reason: 'missing-token',
      message: MISSING_POSTHOG_TOKEN_MESSAGE,
      environment: config.environment
    };
  }
  return {
    init: true,
    token: config.token,
    host: config.host,
    environment: config.environment
  };
}
