export type NumstatSummary = { files: number; added: number; deleted: number; total: number };

// Parses `git diff --numstat` output.
// Each non-blank line is: <added>\t<deleted>\t<path>
// Binary rows look like: -\t-\t<path>, so count the file but add 0 lines.
// Ignore blank lines. total = added + deleted.
export function parseNumstat(text: string): NumstatSummary {
  const lines = text.split('\n');
  let files = 0;
  let added = 0;
  let deleted = 0;

  for (const line of lines) {
    if (!line.trim()) continue;

    const [addedStr, deletedStr] = line.split('\t');

    // Handle binary files where added and deleted are both "-"
    if (addedStr === '-' && deletedStr === '-') {
      files++;
    } else {
      files++;
      added += parseInt(addedStr, 10) || 0;
      deleted += parseInt(deletedStr, 10) || 0;
    }
  }

  return { files, added, deleted, total: added + deleted };
}

// True only when stats.total > cap. Exactly equal to cap is NOT over.
export function exceedsLineCap(stats: NumstatSummary, cap: number): boolean {
  return stats.total > cap;
}
