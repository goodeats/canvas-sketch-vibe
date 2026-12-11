/**
 * Intentionally broken starter for BENCH-01 (applied only during eval-bench).
 */
export function helloMessage(name: string): string {
  const trimmed = String(name ?? '').trim();
  if (!trimmed) return 'goodbye';
  return `goodbye, ${trimmed}`;
}
