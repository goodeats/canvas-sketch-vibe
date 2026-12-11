/**
 * Pure frame-ordering helpers for a ping-pong loop. No Node imports, so the
 * browser (Lab flipbook) can import them from the package root.
 */

/**
 * Order that plays frames forward then backward without repeating the
 * endpoints: `[0..count-1]` followed by `[count-2..1]`.
 *
 * `count <= 2` is returned unchanged, so 0 gives `[]`, 1 gives `[0]`, and
 * 2 gives `[0, 1]`.
 */
export function pingPongOrder(count: number): number[] {
  const length = Math.max(0, Math.floor(count));
  const order = Array.from({ length }, (_, index) => index);
  if (length <= 2) return order;
  for (let index = length - 2; index >= 1; index -= 1) {
    order.push(index);
  }
  return order;
}

/**
 * Return the input items in `pingPongOrder(frames.length)` order. The input is
 * never mutated.
 */
export function pingPongFrames<T>(frames: readonly T[]): T[] {
  return pingPongOrder(frames.length).map((index) => frames[index] as T);
}
