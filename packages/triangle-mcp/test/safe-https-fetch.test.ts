import { EventEmitter } from 'node:events';
import type { RequestOptions } from 'node:https';
import { Readable } from 'node:stream';
import { beforeEach, expect, it, vi } from 'vitest';
import { isBlockedIp, safeHttpsFetch } from '../src/safe-https-fetch.js';

const { lookup, get } = vi.hoisted(() => ({ lookup: vi.fn(), get: vi.fn() }));
vi.mock('node:dns/promises', () => ({ lookup }));
vi.mock('node:https', () => ({ get }));

it.each([
  '::ffff:7f00:1',
  '[::ffff:127.0.0.1]',
  '0:0:0:0:0:FFFF:c0a8:1',
  '::10.0.0.1',
  '[::a9fe:a9fe]',
  '0:0:0:0:0:0:0:1'
])('blocks %s', (address) => {
  expect(isBlockedIp(address)).toBe(true);
});

it.each(['[::ffff:808:808]', '::8.8.8.8', '[2606:4700:4700::1111]'])('allows %s', (address) => {
  expect(isBlockedIp(address)).toBe(false);
});

function serve(location?: string) {
  const connect = vi.fn();
  get.mockImplementationOnce((url: URL, options: RequestOptions, respond: (stream: Readable) => void) => {
    options.lookup?.(url.hostname, { family: 4 }, connect);
    respond(
      Object.assign(Readable.from([Buffer.from('{}')], { objectMode: false }), {
        statusCode: location ? 302 : 200,
        headers: { location }
      })
    );
    return new EventEmitter();
  });
  return connect;
}

beforeEach(() => {
  vi.resetAllMocks();
});
const url = 'https://client.example/client.json';
const publicAnswer = [{ address: '1.1.1.1', family: 4 }];
const privateAnswer = [{ address: '127.0.0.1', family: 4 }];

it('pins the validated address even if the next DNS answer changes', async () => {
  lookup.mockResolvedValueOnce(publicAnswer).mockResolvedValue(privateAnswer);
  const connect = serve();
  expect((await safeHttpsFetch(url, { maxBytes: 100 })).toString()).toBe('{}');
  expect(connect).toHaveBeenCalledWith(null, '1.1.1.1', 4);
  expect(lookup).toHaveBeenCalledTimes(1);
});

it('sends an optional User-Agent on the pinned https hop', async () => {
  lookup.mockResolvedValue(publicAnswer);
  const connect = serve();
  await safeHttpsFetch(url, {
    maxBytes: 100,
    userAgent: 'traingles-retile/1.0 (+https://traingles.com)'
  });
  expect(connect).toHaveBeenCalled();
  expect(get.mock.calls[0]?.[1]?.headers).toMatchObject({
    Accept: 'image/png,image/jpeg,*/*',
    'User-Agent': 'traingles-retile/1.0 (+https://traingles.com)'
  });
});

it('checks DNS again before following a same-host redirect', async () => {
  lookup.mockResolvedValueOnce(publicAnswer).mockResolvedValue(privateAnswer);
  serve('/private');
  await expect(safeHttpsFetch(url, { maxBytes: 100 })).rejects.toThrow('host is not allowed');
});

it('rejects redirects to bracketed mapped loopback before connecting', async () => {
  lookup.mockResolvedValue(publicAnswer);
  serve('https://[::ffff:7f00:1]/');
  await expect(safeHttpsFetch(url, { maxBytes: 100 })).rejects.toThrow('host is not allowed');
  expect(get).toHaveBeenCalledTimes(1);
});
