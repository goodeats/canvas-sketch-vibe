import { describe, expect, it } from 'vitest';
import { isShareSlug, parseSharePublish, ShareInputError, shareImagePath, sharePath } from './shares.js';

describe('share contract', () => {
  it('accepts the 22-char base64url slug and rejects path-like input', () => {
    expect(isShareSlug('9l2y9YK9vQ6O3lUNvOb5MQ')).toBe(true);
    expect(isShareSlug('../api')).toBe(false);
    expect(isShareSlug('short')).toBe(false);
    expect(sharePath('abc')).toBe('/s/abc');
    expect(shareImagePath('abc')).toBe('/s/abc/image.png');
  });

  it('parses the recipe opt-in and defaults an absent body to image only', () => {
    expect(parseSharePublish(null)).toEqual({ includeRecipe: false });
    expect(parseSharePublish({})).toEqual({ includeRecipe: false });
    expect(parseSharePublish({ includeRecipe: true })).toEqual({ includeRecipe: true });
    expect(parseSharePublish({ includeRecipe: false })).toEqual({ includeRecipe: false });
    expect(() => parseSharePublish({ includeRecipe: 'yes' })).toThrow(ShareInputError);
  });
});
