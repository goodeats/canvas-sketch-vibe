import { cookieStoreFromHeader, PostHog, readPostHogCookie } from 'posthog-node';
import { posthogEnvironment, posthogHost, posthogProjectToken } from '../shared/posthog/environment.js';

export type ServerCaptureInput = {
  distinctId: string;
  event: string;
  properties?: Record<string, string | number | boolean>;
};

type CaptureFn = (input: ServerCaptureInput) => void;

/** `undefined` = not yet resolved; `null` = no token (no-op). */
let client: PostHog | null | undefined;
let captureOverride: CaptureFn | undefined;

function resolveClient(): PostHog | null {
  if (client !== undefined) return client;
  const token = posthogProjectToken(process.env);
  if (!token) {
    client = null;
    return null;
  }
  client = new PostHog(token, {
    host: posthogHost(process.env),
    flushAt: 1,
    flushInterval: 0
  });
  return client;
}

/** Prefer the browser `distinct_id` cookie when present (same person as `$pageview`). */
export function distinctIdFromRequestCookie(cookieHeader: string | undefined): string | undefined {
  const token = posthogProjectToken(process.env);
  if (!token || !cookieHeader) return undefined;
  try {
    const state = readPostHogCookie(cookieStoreFromHeader(cookieHeader), token);
    const id = state?.distinctId?.trim();
    return id || undefined;
  } catch {
    return undefined;
  }
}

/**
 * Fire-and-forget product analytics capture. Never throws; no-ops when the project
 * token is unset (tests/dev) or when PostHog transport fails.
 */
export function captureServerEvent(input: ServerCaptureInput): void {
  if (captureOverride) {
    try {
      captureOverride(input);
    } catch {
      // Test doubles must not break callers.
    }
    return;
  }

  try {
    const ph = resolveClient();
    if (!ph) return;
    ph.capture({
      distinctId: input.distinctId,
      event: input.event,
      properties: {
        environment: posthogEnvironment(process.env),
        ...input.properties
      }
    });
  } catch {
    // Product analytics must never break redirects or Studio writes.
  }
}

export async function closeServerPostHog(): Promise<void> {
  const ph = client;
  client = undefined;
  if (!ph) return;
  try {
    await Promise.race([ph.shutdown(), new Promise<void>((resolve) => setTimeout(resolve, 2_000))]);
  } catch {
    // Flush must not delay process exit.
  }
}

/** Test seam: replace capture without talking to PostHog. Pass `undefined` to clear. */
export function setServerCaptureForTests(fn: CaptureFn | undefined): void {
  captureOverride = fn;
}

/** Drop the singleton client so the next capture re-reads env (unit tests). */
export function resetServerPostHogForTests(): void {
  client = undefined;
  captureOverride = undefined;
}

export function hasServerPostHogClientForTests(): boolean {
  return client != null;
}
