import { describe, expect, it } from 'vitest';
import {
  ARTWORK_CURATION_NOTES_MAX,
  ArtworkInputError,
  parseArtworkVariantInput,
  parseCurationNotes,
  variantSummary
} from './artworks.js';

describe('artwork forms', () => {
  it('parses a variant entered as form strings', () => {
    expect(
      parseArtworkVariantInput({
        label: '  Phone wallpaper ',
        pixelWidth: '1290',
        pixelHeight: '2796',
        aspectRatio: '9:16',
        printSize: '',
        dpi: '300'
      })
    ).toEqual({
      label: 'Phone wallpaper',
      pixelWidth: 1290,
      pixelHeight: 2796,
      aspectRatio: '9:16',
      printSize: '',
      dpi: 300
    });
  });

  it('treats a blank DPI as unset and rejects missing pixel size', () => {
    const parsed = parseArtworkVariantInput({ pixelWidth: '100', pixelHeight: '100', dpi: '' });
    expect(parsed.dpi).toBeNull();
    expect(() => parseArtworkVariantInput({ pixelWidth: '', pixelHeight: '100' })).toThrow(ArtworkInputError);
  });

  it('caps curation notes', () => {
    expect(parseCurationNotes('  kept as written  ')).toBe('  kept as written  ');
    expect(() => parseCurationNotes('x'.repeat(ARTWORK_CURATION_NOTES_MAX + 1))).toThrow(/4000/);
  });

  it('summarizes variants for the catalog card', () => {
    expect(variantSummary([])).toBe('No file variants yet');
    expect(
      variantSummary([
        {
          id: 'v1',
          rollId: 'r1',
          label: 'Print',
          pixelWidth: 5400,
          pixelHeight: 7200,
          aspectRatio: '3:4',
          printSize: '18x24',
          dpi: 300,
          createdAt: '',
          updatedAt: ''
        }
      ])
    ).toBe('1 variant · Print');
  });
});
