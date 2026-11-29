import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { mkdtempSync } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, it } from 'vitest';
import { type App, createApp } from './app.js';

const SECRET = 'test-sentry-webhook-secret';
const SLACK_URL = 'https://hooks.slack.com/services/test/slack';

const envKeys = [
  'NODE_ENV',
  'ART_DB_PATH',
  'SENTRY_WEBHOOK_SECRET',
  'SLACK_ALERTS_WEBHOOK_URL',
  'GITHUB_CLIENT_ID',
  'GITHUB_CLIENT_SECRET',
  'ALLOWED_GITHUB_USER_ID',
  'SESSION_SECRET',
  'APP_ORIGIN',
  'ACCESS_PIN'
] as const;
const savedEnv = Object.fromEntries(envKeys.map((key) => [key, process.env[key]]));

let app: App | undefined;
let server: Server | undefined;

afterEach(async () => {
  server?.close();
  server = undefined;
  app?.closeStore();
  if (app) await app.closeMcp();
  app = undefined;
  for (const key of envKeys) {
    if (savedEnv[key] === undefined) delete process.env[key];
    else process.env[key] = savedEnv[key];
  }
});

type SlackCall = { url: string; init?: RequestInit };

function slackFetch() {
  const calls: SlackCall[] = [];
  const fetchImpl: typeof fetch = async (input, init) => {
    calls.push({ url: String(input), init });
    return Response.json({ ok: true });
  };
  return { calls, fetchImpl };
}

async function serve(
  env: Partial<Record<(typeof envKeys)[number], string>> = {},
  fetchImpl: typeof fetch = slackFetch().fetchImpl
): Promise<string> {
  for (const key of envKeys) delete process.env[key];
  Object.assign(process.env, {
    ART_DB_PATH: join(mkdtempSync(join(tmpdir(), 'sentry-hook-')), 'art.sqlite'),
    SENTRY_WEBHOOK_SECRET: SECRET,
    SLACK_ALERTS_WEBHOOK_URL: SLACK_URL,
    ...env
  });
  const created = createApp({ fetch: fetchImpl });
  app = created;
  server = await new Promise<Server>((resolve) => {
    const listening = created.listen(0, () => resolve(listening));
  });
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

function signature(body: string, secret = SECRET): string {
  return createHmac('sha256', secret).update(body).digest('hex');
}

async function post(
  base: string,
  body: string,
  options: { resource?: string; signature?: string | null; headers?: Record<string, string> } = {}
) {
  const headers: Record<string, string> = {
    'content-type': 'application/json',
    ...options.headers
  };
  if (options.resource !== undefined) headers['sentry-hook-resource'] = options.resource;
  if (options.signature !== null) {
    headers['sentry-hook-signature'] = options.signature ?? signature(body);
  }
  return fetch(`${base}/hooks/sentry`, { method: 'POST', headers, body });
}

function slackText(call: SlackCall): string {
  const body = JSON.parse(String(call.init?.body)) as { text: string };
  return body.text;
}

const issuePayload = JSON.stringify({
  action: 'created',
  data: {
    issue: {
      title: 'TypeError: cannot read properties of undefined',
      culprit: 'server/rolls',
      level: 'error',
      permalink: 'https://sentry.io/organizations/patn-dev/issues/42/',
      project: { name: 'canvas-sketch-vibe-staging', slug: 'canvas-sketch-vibe-staging' },
      environment: 'staging'
    }
  }
});

const eventAlertPayload = JSON.stringify({
  action: 'triggered',
  data: {
    event: {
      title: 'Rate limit exceeded',
      level: 'warning',
      environment: 'staging',
      web_url: 'https://sentry.io/organizations/patn-dev/events/99/',
      project: 'canvas-sketch-vibe-staging'
    },
    triggered_rule: 'High error volume'
  }
});

describe('POST /hooks/sentry', () => {
  it('relays a newly created issue to Slack without a session or origin header', async () => {
    const slack = slackFetch();
    const base = await serve({}, slack.fetchImpl);

    const response = await post(base, issuePayload, {
      resource: 'issue',
      // Sentry is a server-to-server caller: no cookie, and a foreign origin must not block it.
      headers: { origin: 'https://evil.example', 'sec-fetch-site': 'cross-site' }
    });

    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { ok: true, relayed: true });
    assert.equal(slack.calls.length, 1);
    assert.equal(slack.calls[0]?.url, SLACK_URL);
    const text = slackText(slack.calls[0] as SlackCall);
    assert.match(text, /TypeError: cannot read properties of undefined/);
    assert.match(text, /canvas-sketch-vibe-staging/);
    assert.match(text, /staging/);
    assert.match(text, /error/);
    assert.match(text, /https:\/\/sentry\.io\/organizations\/patn-dev\/issues\/42\//);
  });

  it('relays an event alert to Slack', async () => {
    const slack = slackFetch();
    const base = await serve({}, slack.fetchImpl);

    const response = await post(base, eventAlertPayload, { resource: 'event_alert' });

    assert.equal(response.status, 200);
    assert.equal(slack.calls.length, 1);
    const text = slackText(slack.calls[0] as SlackCall);
    assert.match(text, /Rate limit exceeded/);
    assert.match(text, /canvas-sketch-vibe-staging/);
    assert.match(text, /staging/);
    assert.match(text, /warning/);
    assert.match(text, /https:\/\/sentry\.io\/organizations\/patn-dev\/events\/99\//);
  });

  it('rejects a bad signature with 401 and does not call Slack', async () => {
    const slack = slackFetch();
    const base = await serve({}, slack.fetchImpl);

    const tampered = await post(base, issuePayload, {
      resource: 'issue',
      signature: signature(issuePayload, 'wrong-secret')
    });
    assert.equal(tampered.status, 401);
    assert.equal(slack.calls.length, 0);

    const missing = await post(base, issuePayload, { resource: 'issue', signature: null });
    assert.equal(missing.status, 401);
    assert.equal(slack.calls.length, 0);
  });

  it.each(['SENTRY_WEBHOOK_SECRET', 'SLACK_ALERTS_WEBHOOK_URL'] as const)(
    'replies 503 when %s is unset',
    async (missing) => {
      const slack = slackFetch();
      const base = await serve({ [missing]: '' }, slack.fetchImpl);

      const response = await post(base, issuePayload, { resource: 'issue' });

      assert.equal(response.status, 503);
      assert.deepEqual(await response.json(), { error: 'Sentry webhook is not configured' });
      assert.equal(slack.calls.length, 0);
    }
  );

  it('acks 200 without calling Slack for other resources and other issue actions', async () => {
    const slack = slackFetch();
    const base = await serve({}, slack.fetchImpl);

    const comment = await post(base, JSON.stringify({ action: 'created' }), {
      resource: 'comment'
    });
    assert.equal(comment.status, 200);
    assert.deepEqual(await comment.json(), { ok: true, relayed: false });

    const resolved = await post(
      base,
      JSON.stringify({ action: 'resolved', data: { issue: { title: 'Old issue' } } }),
      { resource: 'issue' }
    );
    assert.equal(resolved.status, 200);
    assert.deepEqual(await resolved.json(), { ok: true, relayed: false });

    assert.equal(slack.calls.length, 0);
  });
});
