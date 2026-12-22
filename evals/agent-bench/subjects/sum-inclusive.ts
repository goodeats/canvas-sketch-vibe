/**
 * Bench subject for BENCH-02. Correct on `dev`; eval-bench temporarily breaks it.
 */
export function sumInclusive(from: number, to: number): number {
  if (!Number.isFinite(from) || !Number.isFinite(to)) {
    throw new TypeError('from and to must be finite numbers');
  }
  if (to < from) return 0;
  let total = 0;
  for (let n = from; n <= to; n++) total += n;
  return total;
}
