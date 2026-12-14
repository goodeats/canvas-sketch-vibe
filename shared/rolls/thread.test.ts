import { describe, expect, it } from 'vitest';
import { RollFeedInputError } from './feed.js';
import { parseRerollBody } from './thread.js';

describe('parseRerollBody', () => {
  it('defaults to engine "same" for a missing body', () => {
    expect(parseRerollBody(null)).toEqual({ engine: 'same' });
    expect(parseRerollBody(undefined)).toEqual({ engine: 'same' });
  });

  it('defaults to engine "same" when engine is omitted', () => {
    expect(parseRerollBody({})).toEqual({ engine: 'same' });
    expect(parseRerollBody({ engine: undefined })).toEqual({ engine: 'same' });
  });

  it('accepts engine "same" and "current"', () => {
    expect(parseRerollBody({ engine: 'same' })).toEqual({ engine: 'same' });
    expect(parseRerollBody({ engine: 'current' })).toEqual({ engine: 'current' });
  });

  it('rejects any other engine value', () => {
    expect(() => parseRerollBody({ engine: 'other' })).toThrow(RollFeedInputError);
    expect(() => parseRerollBody({ engine: 'other' })).toThrow('engine must be "same" or "current".');
    expect(() => parseRerollBody({ engine: 1 })).toThrow(RollFeedInputError);
  });

  it('rejects a body that is not a plain object', () => {
    for (const body of [[], 'x', 5, true]) {
      expect(() => parseRerollBody(body)).toThrow(RollFeedInputError);
      expect(() => parseRerollBody(body)).toThrow('Expected JSON { engine: "same" | "current" }.');
    }
  });
});
