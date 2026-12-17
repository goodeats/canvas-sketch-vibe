// Backup names sort chronologically as plain strings (they embed an ISO timestamp).
// Keep the newest `keep` names; return the rest, oldest first.
// Throws RangeError if keep is not a non-negative integer.
// Does not mutate the input array. Duplicate names are treated as separate entries.
export function pickBackupsToPrune(names: readonly string[], keep: number): string[] {
  if (!Number.isInteger(keep) || keep < 0) {
    throw new RangeError('keep must be a non-negative integer');
  }

  // Copy and sort ascending
  const sorted = [...names].sort();

  // Return the oldest names that should be pruned
  return sorted.slice(0, Math.max(0, sorted.length - keep));
}
