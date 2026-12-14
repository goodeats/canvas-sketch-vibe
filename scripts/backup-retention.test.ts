import { describe, expect, it } from 'vitest';
import { pickBackupsToPrune } from './backup-retention.js';

describe('pickBackupsToPrune', () => {
  it('returns the oldest backup names to prune when keep is less than total count', () => {
    const result = pickBackupsToPrune(['b-2026-01-03', 'b-2026-01-01', 'b-2026-01-02'], 2);
    expect(result).toEqual(['b-2026-01-01']);
  });

  it('returns all names when keep is 0', () => {
    const result = pickBackupsToPrune(['b-2026-01-03', 'b-2026-01-01', 'b-2026-01-02'], 0);
    expect(result).toEqual(['b-2026-01-01', 'b-2026-01-02', 'b-2026-01-03']);
  });

  it('returns empty array when keep is greater than or equal to the length', () => {
    const result = pickBackupsToPrune(['b-2026-01-03', 'b-2026-01-01'], 3);
    expect(result).toEqual([]);

    const result2 = pickBackupsToPrune(['b-2026-01-03', 'b-2026-01-01'], 2);
    expect(result2).toEqual([]);
  });

  it('returns empty array when input is empty', () => {
    const result = pickBackupsToPrune([], 2);
    expect(result).toEqual([]);
  });

  it('does not mutate the input array', () => {
    const input = ['b-2026-01-03', 'b-2026-01-01', 'b-2026-01-02'];
    const originalInput = [...input];
    pickBackupsToPrune(input, 2);
    expect(input).toEqual(originalInput);
  });

  it('throws RangeError when keep is negative', () => {
    expect(() => pickBackupsToPrune(['b-2026-01-01'], -1)).toThrow(RangeError);
  });

  it('throws RangeError when keep is not an integer', () => {
    expect(() => pickBackupsToPrune(['b-2026-01-01'], 1.5)).toThrow(RangeError);
  });
});
