import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { mkdtempSync } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, it, vi } from 'vitest';
import { type App, createApp } from './app.js';
import {
  environmentFromProjectSlug,
  environmentFromRuleName,
  payloadKeyNames,
  projectFromRuleName
} from './routes/sentry-hook-routes.js';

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

/** `issue.created` with a project object but no environment: the slug infers staging. */
const issueProjectObjectPayload = JSON.stringify({
  action: 'created',
  data: {
    issue: {
      id: '9000000001',
      title: 'Staging issue with a project object',
      level: 'error',
      permalink: 'https://patn-dev.sentry.io/issues/9000000001/',
      project: {
        id: '4512388554489856',
        name: 'canvas-sketch-vibe-staging',
        slug: 'canvas-sketch-vibe-staging'
      }
    }
  }
});

/** Same shape for the plain production project. */
const issueProductionPayload = JSON.stringify({
  action: 'created',
  data: {
    issue: {
      id: '9000000002',
      title: 'Production issue',
      level: 'error',
      permalink: 'https://patn-dev.sentry.io/issues/9000000002/',
      project: {
        id: '4512388554489857',
        name: 'canvas-sketch-vibe',
        slug: 'canvas-sketch-vibe'
      }
    }
  }
});

/** `event_alert` where only the event URL carries the slug, and no environment is tagged. */
const eventAlertUrlOnlyPayload = JSON.stringify({
  action: 'triggered',
  data: {
    event: {
      event_id: 'aaaa1111bbbb2222cccc3333dddd4444',
      title: 'Staging event with a numeric project id',
      level: 'error',
      project: 4512388554489856,
      issue_id: '9000000003',
      metadata: { type: 'SqliteError', value: 'disk image is malformed' },
      tags: [['level', 'error']],
      url: 'https://sentry.io/api/0/projects/patn-dev/canvas-sketch-vibe-staging/events/aaaa1111bbbb2222cccc3333dddd4444/'
    }
  }
});

/** An explicit environment tag wins over the project-slug inference. */
const eventAlertEnvironmentTagPayload = JSON.stringify({
  action: 'triggered',
  data: {
    event: {
      event_id: 'eeee1111ffff2222aaaa3333bbbb4444',
      title: 'Environment tag wins',
      level: 'error',
      project: 4512388554489856,
      issue_id: '9000000004',
      tags: [
        ['environment', 'production'],
        ['level', 'error']
      ],
      url: 'https://sentry.io/api/0/projects/patn-dev/canvas-sketch-vibe-staging/events/eeee1111ffff2222aaaa3333bbbb4444/'
    }
  }
});

/** Test notification with no project slug, no URL, and only the alert rule name. */
const testAlertRuleOnlyPayload = JSON.stringify({
  action: 'triggered',
  data: {
    event: {
      event_id: '1111aaaa2222bbbb3333cccc4444dddd',
      title: '<untitled>',
      level: 'error',
      project: 4512388554489856,
      issue_id: '9000000005'
    },
    triggered_rule: 'Relay new staging issues to #alerts-traingles'
  }
});

const prodRuleOnlyPayload = JSON.stringify({
  action: 'triggered',
  data: {
    event: {
      event_id: '5555aaaa6666bbbb7777cccc8888dddd',
      title: '<untitled>',
      level: 'error',
      project: 4512388554489857,
      issue_id: '9000000006'
    },
    triggered_rule: 'Relay new prod issues to #alerts-traingles'
  }
});

/** Nothing usable: the diagnostic log must expose key names only, never values. */
const unlabelablePayload = JSON.stringify({
  action: 'triggered',
  data: {
    event: {
      event_id: 'secret-event-id-value',
      title: '<untitled>',
      culprit: 'secret-culprit-value',
      tags: [['transaction', 'secret-tag-value']]
    },
    triggered_rule: ''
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

  it('infers staging from an issue project object when no environment is present', async () => {
    const slack = slackFetch();
    const base = await serve({}, slack.fetchImpl);

    const response = await post(base, issueProjectObjectPayload, { resource: 'issue' });

    assert.equal(response.status, 200);
    assert.equal(slack.calls.length, 1);
    const text = slackText(slack.calls[0] as SlackCall);
    assert.match(text, /project: canvas-sketch-vibe-staging \| environment: staging \| level: error/);
  });

  it('infers production from the plain canvas-sketch-vibe project slug', async () => {
    const slack = slackFetch();
    const base = await serve({}, slack.fetchImpl);

    const response = await post(base, issueProductionPayload, { resource: 'issue' });

    assert.equal(response.status, 200);
    assert.equal(slack.calls.length, 1);
    const text = slackText(slack.calls[0] as SlackCall);
    assert.match(text, /project: canvas-sketch-vibe \| environment: production \| level: error/);
  });

  it('resolves project and environment from an event URL when project is a numeric id', async () => {
    const slack = slackFetch();
    const base = await serve({}, slack.fetchImpl);

    const response = await post(base, eventAlertUrlOnlyPayload, { resource: 'event_alert' });

    assert.equal(response.status, 200);
    assert.equal(slack.calls.length, 1);
    const text = slackText(slack.calls[0] as SlackCall);
    assert.match(text, /project: canvas-sketch-vibe-staging \| environment: staging \| level: error/);
    assert.doesNotMatch(text, /unknown project|unknown environment/);
  });

  it('lets an explicit environment tag win over the project-slug inference', async () => {
    const slack = slackFetch();
    const base = await serve({}, slack.fetchImpl);

    const response = await post(base, eventAlertEnvironmentTagPayload, { resource: 'event_alert' });

    assert.equal(response.status, 200);
    assert.equal(slack.calls.length, 1);
    const text = slackText(slack.calls[0] as SlackCall);
    assert.match(text, /project: canvas-sketch-vibe-staging \| environment: production \| level: error/);
  });

  it('resolves the Sentry test notification from its staging alert rule name', async () => {
    const slack = slackFetch();
    const base = await serve({}, slack.fetchImpl);

    const response = await post(base, testAlertRuleOnlyPayload, { resource: 'event_alert' });

    assert.equal(response.status, 200);
    assert.equal(slack.calls.length, 1);
    const text = slackText(slack.calls[0] as SlackCall);
    assert.match(text, /project: canvas-sketch-vibe-staging \| environment: staging \| level: error/);
    assert.doesNotMatch(text, /<untitled>/);
    assert.match(text, /Relay new staging issues to #alerts-traingles/);
  });

  it('resolves a production rule-only notification', async () => {
    const slack = slackFetch();
    const base = await serve({}, slack.fetchImpl);

    const response = await post(base, prodRuleOnlyPayload, { resource: 'event_alert' });

    assert.equal(response.status, 200);
    assert.equal(slack.calls.length, 1);
    const text = slackText(slack.calls[0] as SlackCall);
    assert.match(text, /project: canvas-sketch-vibe \| environment: production \| level: error/);
  });

  it('logs unknown_labels with key names only when nothing resolves the labels', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      const slack = slackFetch();
      const base = await serve({}, slack.fetchImpl);

      const response = await post(base, unlabelablePayload, { resource: 'event_alert' });

      assert.equal(response.status, 200);
      assert.equal(slack.calls.length, 1);
      const text = slackText(slack.calls[0] as SlackCall);
      assert.match(text, /project: unknown project \| environment: unknown environment/);

      const diagnostic = warn.mock.calls
        .map(([line]) => String(line))
        .find((line) => line.includes('"event":"unknown_labels"'));
      assert.ok(diagnostic, 'expected one unknown_labels warn line');
      const fields = JSON.parse(diagnostic) as {
        event: string;
        resource: string;
        missing: string[];
        payloadKeys: string[];
      };
      assert.equal(fields.event, 'unknown_labels');
      assert.equal(fields.resource, 'event_alert');
      assert.deepEqual(fields.missing, ['project', 'environment']);
      assert.ok(fields.payloadKeys.includes('data.event'));
      assert.ok(fields.payloadKeys.includes('data.event.title'));
      assert.ok(fields.payloadKeys.includes('data.event.tags'));
      assert.ok(fields.payloadKeys.includes('data.triggered_rule'));

      assert.doesNotMatch(diagnostic, /secret-event-id-value/);
      assert.doesNotMatch(diagnostic, /secret-culprit-value/);
      assert.doesNotMatch(diagnostic, /secret-tag-value/);
      assert.doesNotMatch(diagnostic, /<untitled>/);
    } finally {
      warn.mockRestore();
    }
  });

  it('maps slugs and rule names to labels through the pure helpers', () => {
    assert.equal(environmentFromProjectSlug('canvas-sketch-vibe-staging'), 'staging');
    assert.equal(environmentFromProjectSlug('canvas-sketch-vibe'), 'production');
    assert.equal(environmentFromProjectSlug('other-project'), undefined);
    assert.equal(environmentFromProjectSlug('4512388554489856'), undefined);

    assert.equal(environmentFromRuleName('Relay new staging issues to #alerts-traingles'), 'staging');
    assert.equal(environmentFromRuleName('Relay new prod issues to #alerts-traingles'), 'production');
    assert.equal(environmentFromRuleName('Relay new production issues to #alerts-traingles'), 'production');
    assert.equal(environmentFromRuleName('Relay every issue to #alerts-traingles'), undefined);
    assert.equal(environmentFromRuleName('Relay new stagingish issues'), undefined);

    assert.equal(
      projectFromRuleName('Relay new staging issues to #alerts-traingles'),
      'canvas-sketch-vibe-staging'
    );
    assert.equal(projectFromRuleName('Relay new prod issues to #alerts-traingles'), 'canvas-sketch-vibe');
    assert.equal(projectFromRuleName('Relay every issue'), undefined);

    assert.deepEqual(payloadKeyNames({ data: { event: { title: 'x' } }, action: 'triggered' }), [
      'action',
      'data',
      'data.event',
      'data.event.title'
    ]);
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
