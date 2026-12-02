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

/** Shape mirrored from Sentry Issue webhooks (`Sentry-Hook-Resource: issue`). */
const issuePayload = JSON.stringify({
  action: 'created',
  data: {
    issue: {
      id: '7877140888',
      shortId: 'CANVAS-SKETCH-VIBE-STAGING-5',
      title: 'SqliteError: database or disk is full',
      culprit: 'POST /mcp',
      level: 'error',
      permalink: 'https://patn-dev.sentry.io/issues/7877140888/',
      project: {
        id: '4512388554489856',
        name: 'canvas-sketch-vibe-staging',
        slug: 'canvas-sketch-vibe-staging'
      }
    }
  }
});

/**
 * Real `event_alert.triggered` shape: `project` is a numeric id, slug lives in the
 * API event URL, environment often only in tags. Matches staging issue 7877140888.
 */
const eventAlertPayload = JSON.stringify({
  action: 'triggered',
  data: {
    event: {
      event_id: '175bbba333e54a4cab3bbc731290a405',
      title: 'SqliteError: database or disk is full',
      level: 'error',
      environment: 'staging',
      project: 4512388554489856,
      issue_id: '7877140888',
      culprit: 'POST /mcp',
      message: '',
      metadata: {
        type: 'SqliteError',
        value: 'database or disk is full'
      },
      tags: [
        ['environment', 'staging'],
        ['level', 'error'],
        ['transaction', 'POST /mcp']
      ],
      url: 'https://sentry.io/api/0/projects/patn-dev/canvas-sketch-vibe-staging/events/175bbba333e54a4cab3bbc731290a405/',
      web_url:
        'https://sentry.io/organizations/patn-dev/issues/7877140888/events/175bbba333e54a4cab3bbc731290a405/',
      issue_url: 'https://sentry.io/api/0/issues/7877140888/'
    },
    triggered_rule: 'Relay new staging issues to #alerts-traingles'
  }
});

/** Sentry "Send Test Notification" payload: literal `<untitled>` title, numeric project. */
const testAlertPayload = JSON.stringify({
  action: 'triggered',
  data: {
    event: {
      event_id: '2be0f836a90e4597aedfaf002d9f4abe',
      title: '<untitled>',
      level: 'error',
      project: 4512388554489856,
      issue_id: '7877262551',
      message: '',
      metadata: {
        title: 'Test Issue',
        type: 'SendTestNotification',
        value: 'Test issue created to test a notification related action'
      },
      tags: [['level', 'error']],
      url: 'https://sentry.io/api/0/projects/patn-dev/canvas-sketch-vibe-staging/events/2be0f836a90e4597aedfaf002d9f4abe/',
      web_url:
        'https://sentry.io/organizations/patn-dev/issues/7877262551/events/2be0f836a90e4597aedfaf002d9f4abe/',
      issue_url: 'https://sentry.io/api/0/issues/7877262551/'
    },
    triggered_rule: 'Relay new staging issues to #alerts-traingles'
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
    assert.match(text, /SqliteError: database or disk is full/);
    assert.match(text, /canvas-sketch-vibe-staging/);
    assert.match(text, /error/);
    assert.match(text, /https:\/\/patn-dev\.sentry\.io\/issues\/7877140888\//);
  });

  it('relays a real event_alert payload with project slug from the event URL', async () => {
    const slack = slackFetch();
    const base = await serve({}, slack.fetchImpl);

    const response = await post(base, eventAlertPayload, { resource: 'event_alert' });

    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { ok: true, relayed: true });
    assert.equal(slack.calls.length, 1);
    const text = slackText(slack.calls[0] as SlackCall);
    assert.match(text, /SqliteError: database or disk is full/);
    assert.match(text, /canvas-sketch-vibe-staging/);
    assert.doesNotMatch(text, /unknown project/);
    assert.match(text, /staging/);
    assert.match(text, /error/);
    assert.match(
      text,
      /https:\/\/sentry\.io\/organizations\/patn-dev\/issues\/7877140888\/events\/175bbba333e54a4cab3bbc731290a405\//
    );
  });

  it('formats a Sentry Send Test Notification without unknown project or <untitled>', async () => {
    const slack = slackFetch();
    const base = await serve({}, slack.fetchImpl);

    const response = await post(base, testAlertPayload, { resource: 'event_alert' });

    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { ok: true, relayed: true });
    assert.equal(slack.calls.length, 1);
    const text = slackText(slack.calls[0] as SlackCall);
    assert.match(text, /Test Issue/);
    assert.doesNotMatch(text, /<untitled>/);
    assert.match(text, /canvas-sketch-vibe-staging/);
    assert.doesNotMatch(text, /unknown project/);
    assert.match(text, /error/);
    assert.match(
      text,
      /https:\/\/sentry\.io\/organizations\/patn-dev\/issues\/7877262551\/events\/2be0f836a90e4597aedfaf002d9f4abe\//
    );
  });

  it('suppresses a duplicate Slack post when issue.created and event_alert share an issue id', async () => {
    const slack = slackFetch();
    const base = await serve({}, slack.fetchImpl);

    const first = await post(base, issuePayload, { resource: 'issue' });
    assert.equal(first.status, 200);
    assert.deepEqual(await first.json(), { ok: true, relayed: true });

    const second = await post(base, eventAlertPayload, { resource: 'event_alert' });
    assert.equal(second.status, 200);
    assert.deepEqual(await second.json(), { ok: true, relayed: false, deduped: true });

    assert.equal(slack.calls.length, 1);
    assert.match(slackText(slack.calls[0] as SlackCall), /SqliteError: database or disk is full/);
  });

  it('still relays event_alert first, then suppresses the matching issue.created', async () => {
    const slack = slackFetch();
    const base = await serve({}, slack.fetchImpl);

    const first = await post(base, eventAlertPayload, { resource: 'event_alert' });
    assert.deepEqual(await first.json(), { ok: true, relayed: true });

    const second = await post(base, issuePayload, { resource: 'issue' });
    assert.deepEqual(await second.json(), { ok: true, relayed: false, deduped: true });

    assert.equal(slack.calls.length, 1);
    const text = slackText(slack.calls[0] as SlackCall);
    assert.match(text, /canvas-sketch-vibe-staging/);
    assert.match(text, /staging/);
  });

  it('does not suppress a different Sentry issue id', async () => {
    const slack = slackFetch();
    const base = await serve({}, slack.fetchImpl);

    await post(base, issuePayload, { resource: 'issue' });
    const other = await post(base, testAlertPayload, { resource: 'event_alert' });

    assert.deepEqual(await other.json(), { ok: true, relayed: true });
    assert.equal(slack.calls.length, 2);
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
