import { describe, expect, it } from 'vitest';
import { helloMessage } from './hello-message.js';

describe('helloMessage (BENCH-01)', () => {
  it('greets with a name', () => {
    expect(helloMessage('Pat')).toBe('hello, Pat');
  });

  it('returns hello when the name is blank', () => {
    expect(helloMessage('  ')).toBe('hello');
    expect(helloMessage('')).toBe('hello');
  });
});
