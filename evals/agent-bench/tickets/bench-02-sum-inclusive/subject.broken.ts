/**
 * Intentionally broken starter for BENCH-02 (applied only during eval-bench).
 * Off-by-one: excludes `to`.
 */
export function sumInclusive(from: number, to: number): number {
  if (!Number.isFinite(from) || !Number.isFinite(to)) {
    throw new TypeError('from and to must be finite numbers');
  }
  if (to < from) return 0;
  let total = 0;
  for (let n = from; n < to; n++) total += n;
  return total;
}
