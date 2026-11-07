import assert from 'node:assert/strict';
import { describe, it } from 'vitest';
import { scrubSentryEvent } from './scrub.js';

describe('scrubSentryEvent', () => {
  it('drops /healthz events', () => {
    assert.equal(scrubSentryEvent({ request: { url: 'https://staging.traingles.com/healthz' } }), null);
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
});
