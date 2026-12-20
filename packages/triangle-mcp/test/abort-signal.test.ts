import { parseRecipe } from '@canvas-sketch-vibe/triangle-core';
import { runSequenceFromFrames } from '@canvas-sketch-vibe/triangle-core/sequence';
import { PNG } from 'pngjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { resolveSequenceFrames } from '../src/resolve-sequence-frames.js';
import { SafeFetchError, safeHttpsFetch } from '../src/safe-https-fetch.js';
import { withRecipeErrors } from '../src/server-helpers.js';
import { forEachRollIndex } from '../src/tools/roll.js';

function solidPng(width: number, height: number, rgba: readonly [number, number, number, number]): Buffer {
  const png = new PNG({ width, height });
  for (let index = 0; index < width * height; index += 1) {
    const offset = index * 4;
    png.data[offset] = rgba[0];
    png.data[offset + 1] = rgba[1];
    png.data[offset + 2] = rgba[2];
    png.data[offset + 3] = rgba[3];
  }
  return PNG.sync.write(png, { deflateLevel: 9 });
}

function pixelRecipe() {
  return {
    schemaVersion: 1,
    name: 'abort-signal-pixel',
    canvas: { width: 32, height: 32, background: '#111111' },
    layers: [
      {
        designs: {
          layout: { style: 'random', count: 4 },
          size: { min: 20, max: 20, format: 'percent', basis: 'canvas-width' },
          palette: ['#000000'],
          fill: { basis: 'pixel' },
          stroke: { basis: 'none' },
          rotate: { basis: 'defined', value: 0 },
          image: {
            source: {
              type: 'data-uri',
              uri: `data:image/png;base64,${solidPng(8, 8, [0, 0, 0, 255]).toString('base64')}`
            },
            fit: 'fill'
          }
        }
      }
    ]
  };
}

function abortError(signal?: AbortSignal): Error {
  if (signal?.reason instanceof Error) return signal.reason;
  return new DOMException('This operation was aborted', 'AbortError');
}

/** AbortSignal that flips to aborted after `allow` successful `aborted` reads (all false). */
function abortAfterChecks(allow: number): AbortSignal {
  let remaining = allow;
  const reason = new DOMException('This operation was aborted', 'AbortError');
  return {
    get aborted() {
      if (remaining > 0) {
        remaining -= 1;
        return false;
      }
      return true;
    },
    reason,
    addEventListener() {},
    removeEventListener() {},
    dispatchEvent() {
      return false;
    },
    onabort: null,
    throwIfAborted() {
      if (this.aborted) throw reason;
    }
  } as AbortSignal;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('withRecipeErrors AbortSignal forwarding', () => {
  it('forwards the SDK handler context including signal to the tool callback', () => {
    const controller = new AbortController();
    const seen: AbortSignal[] = [];
    const handler = withRecipeErrors((_args: { ok: boolean }, ctx: { mcpReq: { signal: AbortSignal } }) => {
      seen.push(ctx.mcpReq.signal);
      return { content: [{ type: 'text' as const, text: 'ok' }] };
    });
    handler({ ok: true }, { mcpReq: { signal: controller.signal } });
    expect(seen).toEqual([controller.signal]);
  });
});

describe('safeHttpsFetch cancellation', () => {
  it('rejects with AbortError when the caller signal is already aborted', async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(
      safeHttpsFetch('https://example.com/frame.png', {
        maxBytes: 1024,
        label: 'frame 0',
        signal: controller.signal
      })
    ).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('aborts an in-flight fetch when the caller signal fires', async () => {
    const controller = new AbortController();
    vi.stubGlobal(
      'fetch',
      vi.fn((_url: string, init?: RequestInit) => {
        return new Promise<Response>((_resolve, reject) => {
          const signal = init?.signal;
          if (signal?.aborted) {
            reject(abortError(signal ?? undefined));
            return;
          }
          signal?.addEventListener('abort', () => reject(abortError(signal ?? undefined)), {
            once: true
          });
        });
      })
    );

    const pending = safeHttpsFetch('https://example.com/slow.png', {
      maxBytes: 1024,
      label: 'frame 0',
      signal: controller.signal,
      timeoutMs: 30_000
    });
    queueMicrotask(() => controller.abort());
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('aborts while streaming the response body when the caller signal fires', async () => {
    const controller = new AbortController();
    const encoder = new TextEncoder();
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init?: RequestInit) => {
        const signal = init?.signal;
        const stream = new ReadableStream<Uint8Array>({
          start(streamController) {
            streamController.enqueue(encoder.encode('chunk-one'));
            const onAbort = () => {
              streamController.error(abortError(signal ?? undefined));
            };
            if (signal?.aborted) {
              onAbort();
              return;
            }
            signal?.addEventListener('abort', onAbort, { once: true });
          }
        });
        return new Response(stream, { status: 200, headers: { 'content-type': 'image/png' } });
      })
    );

    const pending = safeHttpsFetch('https://example.com/stream.png', {
      maxBytes: 1024 * 1024,
      label: 'frame 0',
      signal: controller.signal,
      timeoutMs: 30_000
    });
    queueMicrotask(() => controller.abort());
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('still reports timeout when only the per-fetch timeout aborts', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((_url: string, init?: RequestInit) => {
        return new Promise<Response>((_resolve, reject) => {
          const signal = init?.signal;
          signal?.addEventListener('abort', () => reject(abortError(signal ?? undefined)), {
            once: true
          });
        });
      })
    );

    await expect(
      safeHttpsFetch('https://example.com/hang.png', {
        maxBytes: 1024,
        label: 'frame 0',
        timeoutMs: 20
      })
    ).rejects.toBeInstanceOf(SafeFetchError);
  });
});

describe('sequence mid-loop cancellation', () => {
  it('stops resolving further frames when the signal aborts mid-loop', async () => {
    const frames = [
      solidPng(8, 8, [255, 0, 0, 255]).toString('base64'),
      solidPng(8, 8, [0, 255, 0, 255]).toString('base64'),
      solidPng(8, 8, [0, 0, 255, 255]).toString('base64')
    ];
    // First between-frame check passes; the second frame's check sees aborted.
    await expect(resolveSequenceFrames(frames, { signal: abortAfterChecks(1) })).rejects.toMatchObject({
      name: 'AbortError'
    });
  });

  it('stops rendering further frames when runSequenceFromFrames sees an abort mid-loop', () => {
    const frames = [
      { bytes: solidPng(8, 8, [255, 0, 0, 255]), label: 'frame 0' },
      { bytes: solidPng(8, 8, [0, 255, 0, 255]), label: 'frame 1' },
      { bytes: solidPng(8, 8, [0, 0, 255, 255]), label: 'frame 2' }
    ];
    expect(() =>
      runSequenceFromFrames({
        frames,
        recipe: parseRecipe(pixelRecipe()),
        seed: 'abort-sequence-batch',
        engineVersion: '2.1.0',
        layer: 0,
        fps: 12,
        input: 'inline',
        sourceFrameCount: 3,
        truncated: false,
        signal: abortAfterChecks(1)
      })
    ).toThrow(DOMException);
  });
});

describe('roll mid-loop cancellation', () => {
  it('stops further roll iterations when the signal aborts mid-loop', () => {
    const controller = new AbortController();
    const seen: number[] = [];
    expect(() =>
      forEachRollIndex(5, controller.signal, (index) => {
        seen.push(index);
        if (index === 1) controller.abort();
      })
    ).toThrow(DOMException);
    expect(seen).toEqual([0, 1]);
  });
});
