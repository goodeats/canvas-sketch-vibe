/** Structured auth-gate logs. Never include cookies, CSRF, state, PKCE, codes, or tokens. */

export type AuthLog = {
  msg: 'auth-gate';
  event: string;
  reason?: string;
  method?: string;
  path?: string;
  origin?: string;
  host?: string;
  protocol?: string;
  forwardedProto?: string;
  forwardedHost?: string;
  flyClientIp?: string;
  ip?: string;
  secure?: boolean;
  hasCookieHeader?: boolean;
  hasCsrfSession?: boolean;
  hasCsrfBody?: boolean;
  hasOAuthState?: boolean;
  hasOAuthVerifier?: boolean;
  hasCode?: boolean;
  hasQueryState?: boolean;
  githubError?: string;
};

export function logAuth(fields: Omit<AuthLog, 'msg'>): void {
  console.warn(JSON.stringify({ msg: 'auth-gate', ...fields } satisfies AuthLog));
}
