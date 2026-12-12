import { describe, expect, it } from 'vitest';
import { triangleFaviconDataUri, triangleFaviconSvg } from './favicon.js';
import { createSeededRandom } from './sketch/random.js';

describe('triangle favicon', () => {
  it('draws exactly three triangles on a rounded canvas', () => {
    const svg = triangleFaviconSvg(createSeededRandom(1));

    expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')).toBe(true);
    expect(svg.match(/<polygon /g)).toHaveLength(3);
    expect(svg).toContain('<rect width="32" height="32" rx="7"');
    expect(svg.endsWith('</svg>')).toBe(true);
  });

  it('is deterministic for a seeded random stream', () => {
    const first = triangleFaviconSvg(createSeededRandom(42));
    const second = triangleFaviconSvg(createSeededRandom(42));
    const other = triangleFaviconSvg(createSeededRandom(43));

    expect(first).toBe(second);
    expect(other).not.toBe(first);
  });

  it('encodes the same SVG as an svg data URI', () => {
    const random = createSeededRandom(7);
    const svg = triangleFaviconSvg(random);
    const uri = triangleFaviconDataUri(createSeededRandom(7));

    expect(uri.startsWith('data:image/svg+xml,')).toBe(true);
    expect(decodeURIComponent(uri.slice('data:image/svg+xml,'.length))).toBe(svg);
  });
});
