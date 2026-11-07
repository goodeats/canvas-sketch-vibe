import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import type { Request } from 'express';

export type AuthConfig = {
  clientId: string;
  clientSecret: string;
  allowedGitHubUserId: string;
  sessionSecret: string;
};

const githubKeys = ['GITHUB_CLIENT_ID', 'GITHUB_CLIENT_SECRET', 'ALLOWED_GITHUB_USER_ID'] as const;

const productionHint =
  'Set them on both Fly apps with `fly secrets set --stage` before this deploy (docs/plans/deployment.md)';

export function readAuthConfig(env: NodeJS.ProcessEnv, isProduction: boolean): AuthConfig | undefined {
  const clientId = env.GITHUB_CLIENT_ID;
  const clientSecret = env.GITHUB_CLIENT_SECRET;
  const allowedGitHubUserId = env.ALLOWED_GITHUB_USER_ID;
  const sessionSecret = env.SESSION_SECRET;
  const present = githubKeys.filter((key) => Boolean(env[key]));
  const missingGithub = githubKeys.filter((key) => !env[key]);

  if (isProduction) {
    const missing = [...missingGithub, ...(sessionSecret ? [] : ['SESSION_SECRET'])];
    if (missing.length > 0) {
      throw new Error(`${missing.join(', ')} must be set when NODE_ENV=production. ${productionHint}`);
    }
  } else if (present.length > 0 && missingGithub.length > 0) {
    throw new Error(
      `GitHub auth is partially configured; set ${missingGithub.join(', ')} or unset ${present.join(', ')}`
    );
  } else if (present.length === 0) {
    return undefined;
  }

  if (!allowedGitHubUserId || !/^\d+$/.test(allowedGitHubUserId)) {
    throw new Error(
      'ALLOWED_GITHUB_USER_ID must be the numeric GitHub user id (curl -s https://api.github.com/users/goodeats | jq .id)'
    );
  }

  return {
    clientId: clientId as string,
    clientSecret: clientSecret as string,
    allowedGitHubUserId,
    sessionSecret: sessionSecret ?? (isProduction ? '' : randomBytes(32).toString('hex'))
  };
}

export function digest(value: string): Buffer {
  return createHash('sha256').update(value).digest();
}

export function equalDigest(left: string, right: string): boolean {
  return timingSafeEqual(digest(left), digest(right));
}

export function safeNext(value: unknown): string {
  if (typeof value !== 'string' || !value.startsWith('/')) return '/';
  if (value.startsWith('//') || value.startsWith('/\\') || value.startsWith('/login')) return '/';
  if (value.startsWith('/auth') || value.startsWith('/logout')) return '/';
  return value;
}

export function requestOrigin(request: Request): string {
  const host = request.get('host');
  if (!host) throw new Error('missing Host');
  return `${request.protocol}://${host}`;
}

export function sameOriginPost(request: Request): boolean {
  const header = request.get('origin');
  // Missing Origin, or the opaque origin `null`, still requires the CSRF token.
  // `new URL('null')` throws, so the previous check rejected real browsers that send Origin: null.
  if (!header || header === 'null') return true;
  try {
    const origin = new URL(header);
    return origin.protocol === `${request.protocol}:` && origin.hostname === request.hostname;
  } catch {
    return false;
  }
}
