/**
 * Bench subject for BENCH-03. Correct on `dev`; eval-bench temporarily breaks it.
 */
export function parseFlag(argv: string[], flag: string): string | null {
  const needle = flag.startsWith('--') ? flag : `--${flag}`;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === needle) {
      const next = argv[i + 1];
      if (next == null || next.startsWith('--')) return null;
      return next;
    }
    if (argv[i]?.startsWith(`${needle}=`)) {
      return argv[i].slice(needle.length + 1);
    }
  }
  return null;
}
