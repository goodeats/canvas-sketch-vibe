import { parseNumeric } from '../lab-draft';

export type NumberDraftCommit = { emit: true; value: number | string } | { emit: false };

/** True when a non-numeric draft could still become a number with more keystrokes. */
export function isPartialNumberDraft(raw: string): boolean {
  const trimmed = raw.trim();
  if (trimmed === '') return true;
  if (Number.isFinite(Number(trimmed))) return false;
  if (!/[0-9.]/.test(trimmed)) return /^[+-]?$/.test(trimmed);
  return /^[+-]?(?:\d+\.?\d*|\.\d*)(?:[eE][+-]?\d*)?$/.test(trimmed);
}

/**
 * Decide whether a numeric field draft should update the draft recipe.
 *
 * While typing, partial decimals (`""`, `"-"`, `"0."`, `".3"`), trailing dots,
 * zeroes and invalid text stay local so a parent re-render never swallows the
 * decimal point or flashes a validation error mid-keystroke. On blur the final
 * value is committed, including invalid text so Zod can point at it.
 */
export function numberDraftCommit(raw: string, final: boolean): NumberDraftCommit {
  const trimmed = raw.trim();
  if (trimmed === '') return { emit: true, value: '' };

  const value = Number(trimmed);
  if (!Number.isFinite(value)) {
    if (!final) return { emit: false };
    return { emit: true, value: parseNumeric(raw) };
  }

  if (!final && (value === 0 || trimmed.endsWith('.'))) return { emit: false };
  return { emit: true, value };
}
