export type ScrubbableRequest = {
  url?: string;
  headers?: Record<string, string>;
  cookies?: Record<string, string>;
  query_string?: string | Record<string, string> | Array<[string, string]>;
  data?: unknown;
  env?: Record<string, string>;
};

export type ScrubbableException = {
  values?: Array<{ type?: string; value?: string; mechanism?: { type?: string } }>;
};

export type ScrubbableBreadcrumb = {
  data?: Record<string, unknown>;
  message?: string;
};

export type ScrubbableEvent = {
  message?: string;
  exception?: ScrubbableException;
  request?: ScrubbableRequest;
  extra?: Record<string, unknown>;
  user?: Record<string, unknown> | null;
  breadcrumbs?: ScrubbableBreadcrumb[];
};

const filtered = '[Filtered]';

const sensitiveHeaders = new Set([
  'authorization',
  'cookie',
  'set-cookie',
  'proxy-authorization',
  'x-csrf-token',
  'x-sentry-probe-token'
]);

const sensitiveQuery = new Set([
  'code',
  'state',
  'error',
  'access_token',
  'refresh_token',
  'id_token',
  'token',
  'sentry_probe_token'
]);

function normalizeKey(key: string): string {
  return key.toLowerCase().replace(/[^a-z0-9]/g, '');
}

const sensitiveKeys = new Set(
  [
    'access_pin',
    'access_token',
    'authorization',
    'bearer',
    'client_secret',
    'code',
    'code_verifier',
    'cookie',
    'csrf',
    'github_client_secret',
    'mcp_bearer_token',
    'oauthstate',
    'oauthverifier',
    'password',
    'refresh_token',
    'sentry_dsn',
    'sentry_probe_token',
    'session_secret',
    'set-cookie',
    'state',
    'token'
  ].map(normalizeKey)
);

function isSensitiveKey(key: string): boolean {
  const normalized = normalizeKey(key);
  if (sensitiveKeys.has(normalized)) return true;
  return normalized.includes('secret') || normalized.includes('password') || normalized.endsWith('token');
}

function redactQueryString(query: string): string {
  try {
    const params = new URLSearchParams(query.startsWith('?') ? query.slice(1) : query);
    for (const key of [...params.keys()]) {
      if (sensitiveQuery.has(key.toLowerCase()) || isSensitiveKey(key)) params.set(key, filtered);
    }
    return params.toString();
  } catch {
    return filtered;
  }
}

function redactQuery(query: ScrubbableRequest['query_string']): ScrubbableRequest['query_string'] {
  if (query === undefined) return undefined;
  if (typeof query === 'string') return redactQueryString(query);
  if (Array.isArray(query)) {
    return query.map(([key, value]) =>
      sensitiveQuery.has(key.toLowerCase()) || isSensitiveKey(key) ? [key, filtered] : [key, value]
    );
  }
  const next: Record<string, string> = {};
  for (const [key, value] of Object.entries(query)) {
    next[key] = sensitiveQuery.has(key.toLowerCase()) || isSensitiveKey(key) ? filtered : value;
  }
  return next;
}

function redactUrl(url: string): string {
  try {
    const parsed = new URL(url, 'http://sentry.invalid');
    for (const key of [...parsed.searchParams.keys()]) {
      if (sensitiveQuery.has(key.toLowerCase()) || isSensitiveKey(key)) {
        parsed.searchParams.set(key, filtered);
      }
    }
    if (/^[a-z]+:\/\//i.test(url)) return parsed.toString();
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return url;
  }
}

function redactHeaders(headers: Record<string, string>): Record<string, string> {
  const next: Record<string, string> = {};
  for (const [key, value] of Object.entries(headers)) {
    next[key] = sensitiveHeaders.has(key.toLowerCase()) || isSensitiveKey(key) ? filtered : value;
  }
  return next;
}

const secretQueryInText =
  /([?&](?:code|state|error|access_token|refresh_token|id_token|token|sentry_probe_token|client_secret)=)[^&\s#"]*/gi;

export function redactSecretStrings(text: string): string {
  return text
    .replace(/\bBearer\s+\S+/gi, `Bearer ${filtered}`)
    .replace(/\b(Cookie|Set-Cookie)\s*[:=]\s*(?:[^=;\s]+=[^;\s]*(?:;\s*)?)+/gi, `$1: ${filtered}`)
    .replace(secretQueryInText, `$1${filtered}`);
}

function redactUnknown(value: unknown): unknown {
  if (typeof value === 'string') return redactSecretStrings(value);
  if (Array.isArray(value)) return value.map(redactUnknown);
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    const next: Record<string, unknown> = {};
    for (const [key, nested] of Object.entries(record)) {
      next[key] = isSensitiveKey(key) ? filtered : redactUnknown(nested);
    }
    return next;
  }
  return value;
}

export function sentryRequestPath(url: string | undefined): string | undefined {
  if (!url) return undefined;
  try {
    return new URL(url, 'http://sentry.invalid').pathname;
  } catch {
    return undefined;
  }
}

/** Expected MCP tool failures (validation / not-found / upstream fetch). PAT-490. */
const MCP_CALLER_FACING_ERROR_TYPES = new Set([
  'McpCallerError',
  'RecipeError',
  'StoreError',
  'SafeFetchError',
  'GifDecodeError',
  'SequenceFrameError',
  'MissingEngineError',
  'UnresolvedEnginePinError'
]);

export type ScrubHint = {
  originalException?: unknown;
  mechanism?: { type?: string };
};

function isMcpServerMechanism(event: ScrubbableEvent, hint?: ScrubHint): boolean {
  if (hint?.mechanism?.type === 'auto.ai.mcp_server') return true;
  if (event.exception?.values?.some((item) => item.mechanism?.type === 'auto.ai.mcp_server')) {
    return true;
  }
  const path = sentryRequestPath(event.request?.url);
  return path === '/mcp';
}

function isCallerFacingException(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  if ((error as { mcpCallerFacing?: unknown }).mcpCallerFacing === true) return true;
  return MCP_CALLER_FACING_ERROR_TYPES.has(error.name);
}

export function shouldDropSentryEvent(event: ScrubbableEvent, hint?: ScrubHint): boolean {
  if (sentryRequestPath(event.request?.url) === '/healthz') return true;

  // Drop expected MCP caller/upstream errors that Sentry's MCP wrap still saw (PAT-490).
  if (isCallerFacingException(hint?.originalException) && isMcpServerMechanism(event, hint)) {
    return true;
  }
  if (isMcpServerMechanism(event, hint) && event.exception?.values) {
    for (const item of event.exception.values) {
      if (item.type && MCP_CALLER_FACING_ERROR_TYPES.has(item.type)) return true;
    }
  }
  // Always drop the typed caller-facing class, even without MCP mechanism metadata.
  if (hint?.originalException instanceof Error && hint.originalException.name === 'McpCallerError') {
    return true;
  }
  if (event.exception?.values?.some((item) => item.type === 'McpCallerError')) return true;

  return false;
}

export function scrubSentryEvent<T extends ScrubbableEvent>(event: T, hint?: ScrubHint): T | null {
  if (shouldDropSentryEvent(event, hint)) return null;

  if (event.request) {
    if (event.request.url) event.request.url = redactUrl(event.request.url);
    if (event.request.headers) event.request.headers = redactHeaders(event.request.headers);
    if (event.request.cookies) event.request.cookies = {};
    if (event.request.query_string !== undefined) {
      event.request.query_string = redactQuery(event.request.query_string);
    }
    if (event.request.data !== undefined) event.request.data = redactUnknown(event.request.data);
    if (event.request.env) event.request.env = {};
  }

  if (event.message) event.message = redactSecretStrings(event.message);
  if (event.exception?.values) {
    for (const item of event.exception.values) {
      if (item.value) item.value = redactSecretStrings(item.value);
    }
  }
  if (event.extra) event.extra = redactUnknown(event.extra) as Record<string, unknown>;
  if (event.user) event.user = null;
  if (event.breadcrumbs) {
    for (const crumb of event.breadcrumbs) scrubSentryBreadcrumb(crumb);
  }

  return event;
}

export function scrubSentryBreadcrumb<T extends ScrubbableBreadcrumb>(breadcrumb: T): T {
  if (breadcrumb.message) breadcrumb.message = redactSecretStrings(breadcrumb.message);
  if (breadcrumb.data) breadcrumb.data = redactUnknown(breadcrumb.data) as Record<string, unknown>;
  return breadcrumb;
}
