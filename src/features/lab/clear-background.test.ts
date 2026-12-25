import { expect, it } from 'vitest';
import { clearBackground } from './clear-background';

it('keeps disconnected matches, avoids row wrapping and preserves soft alpha', () => {
  const pixels = new Uint8ClampedArray([0, 255, 255, 0, 255, 255].flatMap((v) => [v, v, v, 128]));
  const output = clearBackground(pixels, 3, 2, 0);
  expect(output.filter((_, i) => i % 4 === 3)).toEqual(new Uint8ClampedArray([128, 0, 0, 128, 0, 0]));
  expect(pixels[11]).toBe(128);
});
it('does not jump diagonally or wrap across a row', () => {
  const pixels = new Uint8ClampedArray([0, 0, 255, 255, 255, 0].flatMap((v) => [v, v, v, 255]));
  expect(clearBackground(pixels, 3, 2, 0)[15]).toBe(255);
});
it('compares with the starting color and rejects empty results or transparent samples', () => {
  const pixels = new Uint8ClampedArray([0, 20, 40].flatMap((v) => [v, 0, 0, 255]));
  const result = clearBackground(pixels, 3, 0, 20);
  expect(result[7]).toBe(0);
  expect(result[11]).toBe(255);
  expect(() => clearBackground(result, 3, 0, 20)).toThrow(/visible/);
  expect(() => clearBackground(pixels, 3, 0, 40)).toThrow(/entire/);
});
