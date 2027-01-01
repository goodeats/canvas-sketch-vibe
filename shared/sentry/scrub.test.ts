import assert from 'node:assert/strict';
import { describe, it } from 'vitest';
import { scrubSentryBreadcrumb, scrubSentryEvent, shouldDropSentryEvent } from './scrub.js';

describe('scrubSentryEvent', () => {
  it('drops /healthz events', () => {
    assert.equal(scrubSentryEvent({ request: { url: 'https://staging.traingles.com/healthz' } }), null);
  });

  it('drops MCP caller-facing tool errors (PAT-490)', () => {
    const caller = Object.assign(new Error('GIF fetch returned HTTP 403'), {
      name: 'SafeFetchError',
      mcpCallerFacing: true
    });
    assert.equal(
      shouldDropSentryEvent(
        {
          request: { url: 'https://staging.traingles.com/mcp' },
          exception: { values: [{ type: 'SafeFetchError', value: caller.message }] }
        },
        { originalException: caller, mechanism: { type: 'auto.ai.mcp_server' } }
      ),
      true
    );
    assert.equal(
      scrubSentryEvent(
        {
          request: { url: 'https://staging.traingles.com/mcp' },
          exception: {
            values: [
              {
                type: 'McpCallerError',
                value: 'pass exactly one of "url" or "uploadId"',
                mechanism: { type: 'auto.ai.mcp_server' }
              }
            ]
          }
        },
        {
          originalException: Object.assign(new Error('pass exactly one of "url" or "uploadId"'), {
            name: 'McpCallerError'
          })
        }
      ),
      null
    );
    assert.equal(
      shouldDropSentryEvent({
        request: { url: 'https://staging.traingles.com/api/rolls' },
        exception: { values: [{ type: 'Error', value: 'database disk image is malformed' }] }
      }),
      false
    );
  });

  it('redacts Authorization, cookies, bearer tokens, ACCESS_PIN, and OAuth code/state', () => {
    const event = scrubSentryEvent({
      request: {
        url: 'https://staging.traingles.com/auth/github/callback?code=oauth-code&state=oauth-state&next=/',
        headers: {
          Authorization: 'Bearer mcp-secret',
          cookie: 'csv_session=abc',
          'set-cookie': 'csv_session=abc',
          'content-type': 'application/json'
        },
        cookies: { csv_session: 'abc' },
        query_string: { code: 'oauth-code', state: 'oauth-state', next: '/' },
        data: {
          ACCESS_PIN: '1234',
          authorization: 'Bearer gho_test',
          nested: { MCP_BEARER_TOKEN: 'mcp', keep: 'ok' }
        },
        env: { SESSION_SECRET: 'nope' }
      },
      extra: { SESSION_SECRET: 'nope', path: '/sketches' },
      user: { ip_address: '1.2.3.4' },
      breadcrumbs: [{ data: { authorization: 'Bearer x' } }]
    });

    assert.ok(event);
    assert.equal(event.request?.headers?.Authorization, '[Filtered]');
    assert.equal(event.request?.headers?.cookie, '[Filtered]');
    assert.equal(event.request?.headers?.['set-cookie'], '[Filtered]');
    assert.equal(event.request?.headers?.['content-type'], 'application/json');
    assert.deepEqual(event.request?.cookies, {});
    assert.deepEqual(event.request?.env, {});
    assert.equal(event.user, null);
    assert.match(event.request?.url ?? '', /code=%5BFiltered%5D/);
    assert.match(event.request?.url ?? '', /state=%5BFiltered%5D/);
    assert.match(event.request?.url ?? '', /next=%2F/);
    assert.deepEqual(event.request?.query_string, {
      code: '[Filtered]',
      state: '[Filtered]',
      next: '/'
    });
    assert.deepEqual(event.request?.data, {
      ACCESS_PIN: '[Filtered]',
      authorization: '[Filtered]',
      nested: { MCP_BEARER_TOKEN: '[Filtered]', keep: 'ok' }
    });
    assert.deepEqual(event.extra, { SESSION_SECRET: '[Filtered]', path: '/sketches' });
    assert.deepEqual(event.breadcrumbs?.[0]?.data, { authorization: '[Filtered]' });
  });

  it('redacts bearer tokens, cookies, OAuth code/state, and secret query params in payload strings', () => {
    const event = scrubSentryEvent({
      message:
        'Authorization: Bearer mcp-secret Cookie: csv_session=abc https://x/callback?code=oauth-code&state=oauth-state&access_token=tok&next=/',
      exception: {
        values: [
          {
            type: 'Error',
            value: 'Set-Cookie: csv_session=abc; HttpOnly failed after ?code=leak&token=shh'
          }
        ]
      },
      breadcrumbs: [
        {
          message: 'GET /auth/github/callback?code=oauth-code&state=oauth-state Bearer gho_test',
          data: { url: 'https://x/login?refresh_token=r1&id_token=i1&keep=1' }
        }
      ],
      extra: { note: 'cookie: session=nope Bearer abc.def' }
    });

    assert.ok(event);
    assert.equal(
      event.message,
      'Authorization: Bearer [Filtered] Cookie: [Filtered] https://x/callback?code=[Filtered]&state=[Filtered]&access_token=[Filtered]&next=/'
    );
    assert.match(event.exception?.values?.[0]?.value ?? '', /^Set-Cookie: \[Filtered\]/);
    assert.match(event.exception?.values?.[0]?.value ?? '', /code=\[Filtered\]/);
    assert.match(event.exception?.values?.[0]?.value ?? '', /token=\[Filtered\]/);
    assert.equal(
      event.breadcrumbs?.[0]?.message,
      'GET /auth/github/callback?code=[Filtered]&state=[Filtered] Bearer [Filtered]'
    );
    assert.equal(
      event.breadcrumbs?.[0]?.data?.url,
      'https://x/login?refresh_token=[Filtered]&id_token=[Filtered]&keep=1'
    );
    assert.equal(event.extra?.note, 'cookie: [Filtered] Bearer [Filtered]');
  });

  it('scrubs breadcrumb message and data for beforeBreadcrumb', () => {
    const crumb = scrubSentryBreadcrumb({
      message: 'Bearer gho_test /callback?code=oauth-code&state=oauth-state',
      data: { authorization: 'Bearer x', path: '/login' }
    });
    assert.equal(crumb.message, 'Bearer [Filtered] /callback?code=[Filtered]&state=[Filtered]');
    assert.deepEqual(crumb.data, { authorization: '[Filtered]', path: '/login' });
  });
});
