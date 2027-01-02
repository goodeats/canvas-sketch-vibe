import type { AppStore } from '../persistence/index.js';
import type { AuthConfig } from './config.js';
import { safeNext } from './config.js';
import {
  type AuthRequestMeta,
  type CompleteGithubResult,
  type CookieSessionBag,
  completeGithubOAuth,
  logoutSession,
  misdirectedGithubCallbackParams,
  type StartGithubResult,
  signedIn,
  startGithubOAuth
} from './flow.js';
import { logAuth } from './log.js';
import {
  completeStagingTestLogin,
  type StagingTestLoginResult,
  stagingTestLoginEnabled
} from './staging-test-login.js';

export type AuthApi = {
  config: AuthConfig;
  isSignedIn(): boolean;
  safeNext(value: unknown): string;
  stagingTestLoginEnabled(): boolean;
  completeStagingTestLogin(input: {
    authorizationHeader: string | null | undefined;
    next?: unknown;
  }): StagingTestLoginResult;
  startGithub(input: {
    next: unknown;
    form: FormData | URLSearchParams | Record<string, unknown>;
  }): StartGithubResult;
  completeGithub(searchParams: URLSearchParams): Promise<CompleteGithubResult>;
  logout(everywhere: boolean): void;
  misdirectedCallback(searchParams: URLSearchParams): URLSearchParams | null;
  logMisdirectedCallback(): void;
};

export function createAuthApi(options: {
  store: AppStore;
  config: AuthConfig;
  fetchImpl: typeof fetch;
  getSession: () => CookieSessionBag | undefined;
  setSession: (value: CookieSessionBag | null) => void;
  meta: () => AuthRequestMeta;
}): AuthApi {
  const { store, config, fetchImpl, getSession, setSession, meta } = options;

  return {
    config,
    isSignedIn() {
      return Boolean(signedIn(store, getSession()));
    },
    safeNext,
    stagingTestLoginEnabled() {
      return stagingTestLoginEnabled(process.env);
    },
    completeStagingTestLogin({ authorizationHeader, next }) {
      let session = getSession();
      if (!session) {
        setSession({});
        session = getSession() ?? {};
      }
      return completeStagingTestLogin({
        store,
        config,
        env: process.env,
        authorizationHeader,
        session,
        setSession,
        next,
        meta: meta()
      });
    },
    startGithub({ next, form }) {
      let session = getSession();
      if (!session) {
        setSession({});
        session = getSession() ?? {};
      }
      return startGithubOAuth({
        store,
        config,
        session,
        next,
        form,
        meta: meta()
      });
    },
    completeGithub(searchParams) {
      let session = getSession();
      if (!session) {
        setSession({});
        session = getSession() ?? {};
      }
      return completeGithubOAuth({
        store,
        config,
        fetchImpl,
        session,
        setSession,
        searchParams,
        meta: meta()
      });
    },
    logout(everywhere) {
      logoutSession({
        store,
        session: getSession(),
        setSession,
        everywhere
      });
    },
    misdirectedCallback: misdirectedGithubCallbackParams,
    logMisdirectedCallback() {
      logAuth({
        event: 'misdirected_oauth_callback',
        reason: 'code_on_authorize_path',
        ...meta()
      });
    }
  };
}
