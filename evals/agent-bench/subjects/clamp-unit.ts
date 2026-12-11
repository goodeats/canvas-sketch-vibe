/**
 * Bench subject for BENCH-04. Correct on `dev`; eval-bench temporarily breaks it.
 */
export function clampUnit(value: number): number {
  if (!Number.isFinite(value)) return 0;
  if (value < 0) return 0;
  if (value > 1) return 1;
  return value;
}
