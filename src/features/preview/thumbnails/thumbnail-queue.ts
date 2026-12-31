export interface ThumbnailQueueOptions {
  /** Maximum number of renders running at once. */
  concurrency?: number;
  /** Maximum number of resolved thumbnails kept in memory (oldest used is evicted first). */
  maxEntries?: number;
}

export interface ThumbnailQueue {
  peek(key: string): string | undefined;
  request(key: string, render: () => Promise<string>): Promise<string>;
  clear(): void;
}

interface QueueItem {
  key: string;
  render: () => Promise<string>;
  resolve: (value: string) => void;
  reject: (reason: unknown) => void;
}

/**
 * Small concurrency-limited render queue with an LRU result cache.
 *
 * Two cards asking for the same key share one render. Failed renders are not
 * cached, so a later request can try again.
 */
export function createThumbnailQueue({
  concurrency = 2,
  maxEntries = 48
}: ThumbnailQueueOptions = {}): ThumbnailQueue {
  const limit = Math.max(1, Math.floor(concurrency));
  const capacity = Math.max(1, Math.floor(maxEntries));
  const resolved = new Map<string, string>();
  const pending = new Map<string, Promise<string>>();
  const waiting: QueueItem[] = [];
  let active = 0;

  const touch = (key: string) => {
    const value = resolved.get(key);
    if (value === undefined) {
      return;
    }
    resolved.delete(key);
    resolved.set(key, value);
  };

  const settle = (key: string, value: string) => {
    resolved.delete(key);
    resolved.set(key, value);
    while (resolved.size > capacity) {
      const oldest = resolved.keys().next().value;
      if (oldest === undefined) {
        break;
      }
      resolved.delete(oldest);
    }
  };

  const drain = () => {
    while (active < limit && waiting.length > 0) {
      const item = waiting.shift();
      if (!item) {
        return;
      }
      active += 1;

      let task: Promise<string>;
      try {
        task = Promise.resolve(item.render());
      } catch (error) {
        active -= 1;
        pending.delete(item.key);
        item.reject(error);
        continue;
      }

      void task
        .then(
          (value) => {
            settle(item.key, value);
            pending.delete(item.key);
            item.resolve(value);
          },
          (error: unknown) => {
            pending.delete(item.key);
            item.reject(error);
          }
        )
        .finally(() => {
          active -= 1;
          drain();
        });
    }
  };

  return {
    peek(key) {
      const value = resolved.get(key);
      if (value !== undefined) {
        touch(key);
      }
      return value;
    },
    request(key, render) {
      const cached = resolved.get(key);
      if (cached !== undefined) {
        touch(key);
        return Promise.resolve(cached);
      }

      const inFlight = pending.get(key);
      if (inFlight) {
        return inFlight;
      }

      const promise = new Promise<string>((resolve, reject) => {
        waiting.push({ key, render, resolve, reject });
      });
      pending.set(key, promise);
      drain();
      return promise;
    },
    clear() {
      resolved.clear();
    }
  };
}
