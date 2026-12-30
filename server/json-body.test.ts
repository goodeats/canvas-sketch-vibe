import { expect, it } from 'vitest';
import { AppError, getErrorMessage } from './errors.js';
import { readJsonBody } from './json-body.js';
import { shareFailure } from './services/share-service.js';

it('redacts unexpected server errors and preserves public errors', () => {
  expect(shareFailure(new Error('internal'), 'Failed')).toEqual({
    kind: 'json',
    status: 500,
    body: { message: 'Failed' }
  });
  expect(getErrorMessage(new AppError('public', 500), 'Failed')).toBe('public');
  expect(getErrorMessage(new Error('invalid'), 'Failed', 400)).toBe('invalid');
});

it('limits declared and streamed JSON bytes', async () => {
  const limit = 4194304;
  const read = (text: string, length?: number) =>
    readJsonBody(
      new Request('http://localhost', {
        method: 'POST',
        body: text,
        headers: length === undefined ? {} : { 'content-length': String(length) }
      })
    );
  expect(await read('{"x":1}')).toEqual({ x: 1 });
  const full = '0'.padEnd(limit);
  expect(await read(full)).toBe(0);
  await expect(read('0', limit + 1)).rejects.toMatchObject({ status: 413 });
  const chunks = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(new TextEncoder().encode(full));
      controller.enqueue(new Uint8Array([32]));
      controller.close();
    }
  });
  const init = { method: 'POST', body: chunks, duplex: 'half' as const };
  await expect(readJsonBody(new Request('http://localhost', init))).rejects.toMatchObject({ status: 413 });
  await expect(read(full + ' ', 1)).rejects.toMatchObject({ status: 413 });
  await expect(read('{')).rejects.toMatchObject({ status: 400 });
});
