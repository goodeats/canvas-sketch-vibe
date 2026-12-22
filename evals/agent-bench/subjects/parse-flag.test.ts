import { describe, expect, it } from 'vitest';
import { parseFlag } from './parse-flag.js';

describe('parseFlag (BENCH-03)', () => {
  it('reads a space-separated flag value', () => {
    expect(parseFlag(['--seed', '42', '--x'], 'seed')).toBe('42');
  });

  it('reads an equals-form flag value', () => {
    expect(parseFlag(['--seed=99'], '--seed')).toBe('99');
  });

  it('returns null when the flag is missing or has no value', () => {
    expect(parseFlag(['--other', '1'], 'seed')).toBeNull();
    expect(parseFlag(['--seed'], 'seed')).toBeNull();
  });
});
