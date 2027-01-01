import { lookup } from 'node:dns/promises';
import { get } from 'node:https';
import { isIP } from 'node:net';
import { Readable } from 'node:stream';
import { McpCallerError } from './mcp-caller-error.js';

export const SAFE_FETCH_TIMEOUT_MS = 10_000;
export const SAFE_FETCH_MAX_REDIRECTS = 3;

/** SSRF-safe fetch failure (HTTP non-2xx, timeout, size cap, blocked host). Caller-facing. */
export class SafeFetchError extends McpCallerError {
  constructor(message: string) {
    super(message);
    this.name = 'SafeFetchError';
  }
}

/** True when the host/IP must not be fetched (loopback, link-local, private, CGNAT, etc.). */
export function isBlockedIp(input: string): boolean {
  const address = input.replace(/^\[(.*)\]$/, '$1');
  const version = isIP(address);
  if (version === 4) {
    const parts = address.split('.').map((part) => Number(part));
    const [a = 0, b = 0] = parts;
    if (a === 0) return true; // 0.0.0.0/8
    if (a === 10) return true; // 10.0.0.0/8
    if (a === 127) return true; // 127.0.0.0/8
    if (a === 169 && b === 254) return true; // link-local
    if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
    if (a === 192 && b === 168) return true; // 192.168.0.0/16
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
    if (a >= 224) return true; // multicast / reserved
    return false;
  }
  if (version === 6) {
    if (address.includes('%')) return true;
    // URL compresses expanded groups and converts dotted tails to hex.
    const normalized = new URL(`https://[${address}]/`).hostname.slice(1, -1);
    const embedded = /^::(?:ffff:)?([a-f0-9]{1,4}):([a-f0-9]{1,4})$/.exec(normalized);
    if (embedded?.[1] && embedded[2]) {
      const high = Number.parseInt(embedded[1], 16);
      const low = Number.parseInt(embedded[2], 16);
      return isBlockedIp([high >> 8, high & 255, low >> 8, low & 255].join('.'));
    }
    // A single remaining group (or none) embeds an address in 0.0.0.0/8.
    return /^::[a-f0-9]{0,4}$|^f[cd]|^fe[89ab]|^ff/.test(normalized);
  }
  return true;
}

async function resolveSafeHostname(host: string) {
  const hostname = host.replace(/^\[(.*)\]$/, '$1');
  if (hostname === 'localhost' || hostname.endsWith('.localhost')) {
    throw new SafeFetchError('triangle sequence: frame URL host is not allowed');
  }
  if (isIP(hostname)) {
    if (isBlockedIp(hostname)) {
      throw new SafeFetchError('triangle sequence: frame URL host is not allowed');
    }
    return;
  }
  let records: Array<{ address: string; family: number }>;
  try {
    records = await lookup(hostname, { all: true, verbatim: true });
  } catch {
    throw new SafeFetchError(`triangle sequence: could not resolve frame URL host ${hostname}`);
  }
  const first = records[0];
  if (!first) {
    throw new SafeFetchError(`triangle sequence: could not resolve frame URL host ${hostname}`);
  }
  for (const record of records) {
    if (isBlockedIp(record.address)) {
      throw new SafeFetchError('triangle sequence: frame URL host is not allowed');
    }
  }
  return first;
}

function fetchHop(
  url: URL,
  record: Awaited<ReturnType<typeof resolveSafeHostname>>,
  signal: AbortSignal,
  accept = 'image/png,image/jpeg,*/*',
  userAgent?: string
): Promise<Response> {
  const headers: Record<string, string> = { Accept: accept };
  if (userAgent !== undefined && userAgent.length > 0) {
    headers['User-Agent'] = userAgent;
  }
  // Literal IPs have no second DNS lookup.
  if (!record) return fetch(url, { redirect: 'manual', signal, headers });
  return new Promise((resolve, reject) => {
    // Keep the hostname for Host and TLS verification. Never reuse a socket from another hop.
    get(
      url,
      {
        agent: false,
        signal,
        headers,
        family: record.family,
        lookup: (_host, _options, callback) => callback(null, record.address, record.family)
      },
      (res) => {
        const status = res.statusCode ?? 0;
        if (status < 200 || status > 599) {
          res.destroy();
          reject(new Error('Invalid HTTP status'));
          return;
        }
        const responseHeaders = new Headers();
        if (res.headers.location) responseHeaders.set('location', res.headers.location);
        if (res.headers['content-length'])
          responseHeaders.set('content-length', res.headers['content-length']);
        if (res.headers['content-type']) responseHeaders.set('content-type', res.headers['content-type']);
        const noBody = status === 204 || status === 205 || status === 304;
        if (noBody) res.destroy();
        resolve(
          new Response(noBody ? null : (Readable.toWeb(res) as ReadableStream<Uint8Array>), {
            status,
            headers: responseHeaders
          })
        );
      }
    ).on('error', reject);
  });
}

function assertHttpsUrl(value: string): URL {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new SafeFetchError('triangle sequence: frame URL is not a valid https URL');
  }
  if (url.protocol !== 'https:') {
    throw new SafeFetchError('triangle sequence: frame URLs must use https');
  }
  if (url.username || url.password) {
    throw new SafeFetchError('triangle sequence: frame URLs must not include credentials');
  }
  return url;
}

function abortError(signal?: AbortSignal): Error {
  if (signal?.reason instanceof Error) return signal.reason;
  return new DOMException('This operation was aborted', 'AbortError');
}

/**
 * Fetch https bytes with SSRF guards: https only, DNS private-IP block, redirect re-check,
 * timeout, optional caller `AbortSignal`, and a hard max byte length while streaming the body.
 */
export async function safeHttpsFetch(
  urlString: string,
  options: {
    maxBytes: number;
    timeoutMs?: number;
    label?: string;
    signal?: AbortSignal;
    /** Override the request Accept header (sequence defaults to PNG/JPEG). */
    accept?: string;
    /**
     * Optional User-Agent (e.g. retile_gif sends a descriptive product UA so CDNs like
     * Wikimedia that reject empty/default agents return the GIF instead of HTTP 403).
     */
    userAgent?: string;
    /**
     * When set, require a matching Content-Type after redirects succeed.
     * Missing Content-Type is allowed so CDNs that omit it still work; magic-byte checks stay with the caller.
     */
    assertContentType?: (contentType: string | null) => boolean;
  } = {
    maxBytes: 0
  }
): Promise<Buffer> {
  const label = options.label ?? 'frame';
  const timeoutMs = options.timeoutMs ?? SAFE_FETCH_TIMEOUT_MS;
  if (!Number.isInteger(options.maxBytes) || options.maxBytes < 1) {
    throw new SafeFetchError(`triangle sequence: ${label} fetch maxBytes must be a positive integer`);
  }
  if (options.signal?.aborted) throw abortError(options.signal);

  let current = assertHttpsUrl(urlString);
  for (let redirect = 0; redirect <= SAFE_FETCH_MAX_REDIRECTS; redirect += 1) {
    if (options.signal?.aborted) throw abortError(options.signal);
    const record = await resolveSafeHostname(current.hostname);
    const timeoutSignal = AbortSignal.timeout(timeoutMs);
    const signal = options.signal ? AbortSignal.any([options.signal, timeoutSignal]) : timeoutSignal;
    let response: Response;
    try {
      response = await fetchHop(current, record, signal, options.accept, options.userAgent);
    } catch (error) {
      if ((error as Error).name === 'AbortError') {
        if (options.signal?.aborted) throw abortError(options.signal);
        throw new SafeFetchError(`triangle sequence: timed out fetching ${label}`);
      }
      throw new SafeFetchError(`triangle sequence: failed to fetch ${label} (${(error as Error).message})`);
    }

    if ([301, 302, 303, 307, 308].includes(response.status)) {
      await response.body?.cancel();
      const location = response.headers.get('location');
      if (!location) {
        throw new SafeFetchError(`triangle sequence: ${label} redirect missing Location`);
      }
      if (redirect === SAFE_FETCH_MAX_REDIRECTS) {
        throw new SafeFetchError(`triangle sequence: ${label} exceeded redirect limit`);
      }
      current = assertHttpsUrl(new URL(location, current).toString());
      continue;
    }

    if (!response.ok) {
      await response.body?.cancel();
      throw new SafeFetchError(`triangle sequence: ${label} fetch returned HTTP ${response.status}`);
    }

    if (options.assertContentType) {
      const contentType = response.headers.get('content-type');
      if (contentType !== null && !options.assertContentType(contentType)) {
        await response.body?.cancel();
        throw new SafeFetchError(
          `triangle sequence: ${label} Content-Type must be image/gif (got ${contentType})`
        );
      }
    }

    const lengthHeader = response.headers.get('content-length');
    if (lengthHeader !== null) {
      const length = Number(lengthHeader);
      if (Number.isFinite(length) && length > options.maxBytes) {
        await response.body?.cancel();
        throw new SafeFetchError(`triangle sequence: ${label} exceeds ${options.maxBytes} byte limit`);
      }
    }

    if (!response.body) {
      throw new SafeFetchError(`triangle sequence: ${label} response had no body`);
    }

    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    try {
      for (;;) {
        if (signal.aborted) {
          await reader.cancel().catch(() => {});
          if (options.signal?.aborted) throw abortError(options.signal);
          throw new SafeFetchError(`triangle sequence: timed out fetching ${label}`);
        }
        let done: boolean;
        let value: Uint8Array | undefined;
        try {
          ({ done, value } = await reader.read());
        } catch (error) {
          if ((error as Error).name === 'AbortError') {
            if (options.signal?.aborted) throw abortError(options.signal);
            throw new SafeFetchError(`triangle sequence: timed out fetching ${label}`);
          }
          throw new SafeFetchError(
            `triangle sequence: failed to fetch ${label} (${(error as Error).message})`
          );
        }
        if (done) break;
        if (!value) continue;
        total += value.byteLength;
        if (total > options.maxBytes) {
          await reader.cancel().catch(() => {});
          throw new SafeFetchError(`triangle sequence: ${label} exceeds ${options.maxBytes} byte limit`);
        }
        chunks.push(value);
      }
    } finally {
      reader.releaseLock();
    }
    return Buffer.concat(chunks, total);
  }

  throw new SafeFetchError(`triangle sequence: ${label} exceeded redirect limit`);
}
