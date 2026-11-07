import { createHash, randomBytes } from 'node:crypto';

export const GITHUB_AUTHORIZE_URL = 'https://github.com/login/oauth/authorize';
export const GITHUB_TOKEN_URL = 'https://github.com/login/oauth/access_token';
export const GITHUB_USER_URL = 'https://api.github.com/user';
const userAgent = 'canvas-sketch-vibe';

export type GitHubUser = {
  id: number;
  login: string;
  name: string | null;
  email: string | null;
};

export type PkcePair = {
  verifier: string;
  challenge: string;
};

export function generateState(): string {
  return randomBytes(32).toString('base64url');
}

export function generatePkce(): PkcePair {
  const verifier = randomBytes(32).toString('base64url');
  const challenge = createHash('sha256').update(verifier).digest('base64url');
  return { verifier, challenge };
}

export function createAuthorizationUrl(options: {
  clientId: string;
  redirectUri: string;
  state: string;
  codeChallenge: string;
}): URL {
  const url = new URL(GITHUB_AUTHORIZE_URL);
  url.searchParams.set('client_id', options.clientId);
  url.searchParams.set('redirect_uri', options.redirectUri);
  url.searchParams.set('state', options.state);
  url.searchParams.set('code_challenge', options.codeChallenge);
  url.searchParams.set('code_challenge_method', 'S256');
  url.searchParams.set('allow_signup', 'false');
  return url;
}

export class GitHubOAuthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'GitHubOAuthError';
  }
}

export async function exchangeAuthorizationCode(
  fetchImpl: typeof fetch,
  options: {
    clientId: string;
    clientSecret: string;
    code: string;
    redirectUri: string;
    codeVerifier: string;
  }
): Promise<string> {
  const response = await fetchImpl(GITHUB_TOKEN_URL, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/x-www-form-urlencoded',
      'User-Agent': userAgent
    },
    body: new URLSearchParams({
      client_id: options.clientId,
      client_secret: options.clientSecret,
      code: options.code,
      redirect_uri: options.redirectUri,
      code_verifier: options.codeVerifier
    })
  });
  const payload = (await response.json()) as {
    access_token?: string;
    error?: string;
    error_description?: string;
  };
  if (!response.ok || !payload.access_token) {
    throw new GitHubOAuthError(
      payload.error_description ?? payload.error ?? `GitHub token HTTP ${response.status}`
    );
  }
  return payload.access_token;
}

export async function getGitHubUser(fetchImpl: typeof fetch, accessToken: string): Promise<GitHubUser> {
  const response = await fetchImpl(GITHUB_USER_URL, {
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${accessToken}`,
      'User-Agent': userAgent,
      'X-GitHub-Api-Version': '2022-11-28'
    }
  });
  if (!response.ok) {
    throw new GitHubOAuthError(`GitHub user HTTP ${response.status}`);
  }
  const payload = (await response.json()) as {
    id?: unknown;
    login?: unknown;
    name?: unknown;
    email?: unknown;
  };
  if (typeof payload.id !== 'number' || typeof payload.login !== 'string') {
    throw new GitHubOAuthError('GitHub user response was missing id or login');
  }
  return {
    id: payload.id,
    login: payload.login,
    name: typeof payload.name === 'string' ? payload.name : null,
    email: typeof payload.email === 'string' ? payload.email : null
  };
}
