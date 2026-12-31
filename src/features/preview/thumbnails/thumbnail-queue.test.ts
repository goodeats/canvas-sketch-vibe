import { expect, it, vi } from 'vitest';
import { createThumbnailQueue } from './thumbnail-queue';

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

it('limits concurrent renders and starts queued work as slots free up', async () => {
  const queue = createThumbnailQueue({ concurrency: 2 });
  const pendingA = deferred<string>();
  const pendingB = deferred<string>();
  const pendingC = deferred<string>();
  let started = 0;
  const render = (task: Promise<string>) => () => {
    started += 1;
    return task;
  };

  const first = queue.request('a', render(pendingA.promise));
  const second = queue.request('b', render(pendingB.promise));
  const third = queue.request('c', render(pendingC.promise));
  expect(started).toBe(2);

  pendingA.resolve('a-src');
  await expect(first).resolves.toBe('a-src');
  expect(started).toBe(3);

  pendingB.resolve('b-src');
  pendingC.resolve('c-src');
  await expect(Promise.all([second, third])).resolves.toEqual(['b-src', 'c-src']);
});

it('shares one render for duplicate requests and serves later requests from cache', async () => {
  const queue = createThumbnailQueue();
  const render = vi.fn(async () => 'rendered');

  const [first, second] = await Promise.all([queue.request('same', render), queue.request('same', render)]);
  expect(first).toBe('rendered');
  expect(second).toBe('rendered');
  expect(render).toHaveBeenCalledTimes(1);

  await expect(queue.request('same', render)).resolves.toBe('rendered');
  expect(render).toHaveBeenCalledTimes(1);
  expect(queue.peek('same')).toBe('rendered');
});

it('does not cache failures so a later request can retry', async () => {
  const queue = createThumbnailQueue();
  let attempts = 0;
  const render = vi.fn(async () => {
    attempts += 1;
    if (attempts === 1) throw new Error('bad sketch');
    return 'recovered';
  });

  await expect(queue.request('broken', render)).rejects.toThrow('bad sketch');
  expect(queue.peek('broken')).toBeUndefined();
  await expect(queue.request('broken', render)).resolves.toBe('recovered');
  expect(render).toHaveBeenCalledTimes(2);
});

it('evicts the least recently used result when the cache is full', async () => {
  const queue = createThumbnailQueue({ maxEntries: 2 });
  const render = (value: string) => async () => value;

  await queue.request('a', render('a'));
  await queue.request('b', render('b'));
  expect(queue.peek('a')).toBe('a');
  await queue.request('c', render('c'));

  expect(queue.peek('b')).toBeUndefined();
  expect(queue.peek('a')).toBe('a');
  expect(queue.peek('c')).toBe('c');
});
