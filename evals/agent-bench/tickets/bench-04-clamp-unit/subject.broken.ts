/**
 * Intentionally broken starter for BENCH-04 (applied only during eval-bench).
 * Upper bound is not clamped.
 */
export function clampUnit(value: number): number {
  if (!Number.isFinite(value)) return 0;
  if (value < 0) return 0;
  return value;
}
