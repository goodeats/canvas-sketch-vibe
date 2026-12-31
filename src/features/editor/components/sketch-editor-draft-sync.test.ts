import { expect, it } from 'vitest';
import { isStaleDraftEcho } from './sketch-editor-draft-sync';

it('ignores a parent draft that still matches the value we edited away from', () => {
  expect(isStaleDraftEcho('"later"', '"later"')).toBe(true);
  expect(isStaleDraftEcho('"later"', null)).toBe(false);
  expect(isStaleDraftEcho('"pending"', '"later"')).toBe(false);
});
