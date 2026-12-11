/**
 * Bench subject for BENCH-01. Correct on `dev`; eval-bench temporarily breaks it.
 * Do not change the public contract without updating the ticket's broken starter.
 */
export function helloMessage(name: string): string {
  const trimmed = String(name ?? '').trim();
  if (!trimmed) return 'hello';
  return `hello, ${trimmed}`;
}
