/**
 * Intentionally broken starter for BENCH-03 (applied only during eval-bench).
 * Equals-form values are ignored.
 */
export function parseFlag(argv: string[], flag: string): string | null {
  const needle = flag.startsWith('--') ? flag : `--${flag}`;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === needle) {
      const next = argv[i + 1];
      if (next == null || next.startsWith('--')) return null;
      return next;
    }
  }
  return null;
}
