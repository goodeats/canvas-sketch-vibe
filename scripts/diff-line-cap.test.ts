import { describe, expect, it } from 'vitest';
import { exceedsLineCap, parseNumstat } from './diff-line-cap.js';

describe('parseNumstat', () => {
  it('handles empty string', () => {
    const result = parseNumstat('');
    expect(result).toEqual({ files: 0, added: 0, deleted: 0, total: 0 });
  });

  it('parses regular lines', () => {
    const result = parseNumstat('3\t1\ta.ts\n10\t0\tb.ts\n');
    expect(result).toEqual({ files: 2, added: 13, deleted: 1, total: 14 });
  });

  it('handles binary files', () => {
    const result = parseNumstat('-\t-\timg.png\n2\t2\tc.ts');
    expect(result).toEqual({ files: 2, added: 2, deleted: 2, total: 4 });
  });
});

describe('exceedsLineCap', () => {
  it('returns correct values', () => {
    // Total 14
    expect(exceedsLineCap({ files: 2, added: 13, deleted: 1, total: 14 }, 14)).toBe(false);
    expect(exceedsLineCap({ files: 2, added: 13, deleted: 1, total: 14 }, 13)).toBe(true);
    expect(exceedsLineCap({ files: 2, added: 13, deleted: 1, total: 14 }, 100)).toBe(false);
  });
});
