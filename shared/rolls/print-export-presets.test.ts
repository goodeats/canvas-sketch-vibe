import assert from 'node:assert/strict';
import { describe, it } from 'vitest';
import { buildRollDownloadName } from './export.js';
import {
  ALL_PRINT_EXPORT_PRESETS,
  findPrintExportPreset,
  PRINTFUL_EXPORT_PRESETS,
  printExportFilenameSlug,
  resolvePrintExportPixels
} from './print-export-presets.js';

describe('Printful export presets', () => {
  it('resolves every Printful master to the exact 300 DPI pixel box', () => {
    const expected: Record<string, [number, number]> = {
      '12x18': [3600, 5400],
      '18x24': [5400, 7200],
      '16x20': [4800, 6000],
      '24x36': [7200, 10800],
      'mug-11oz': [2700, 1100],
      'iphone-case': [1800, 3200],
      'sticker-5x5': [1500, 1500]
    };

    for (const preset of PRINTFUL_EXPORT_PRESETS) {
      const pixels = resolvePrintExportPixels(preset);
      const [widthPx, heightPx] = expected[preset.id]!;
      assert.equal(pixels.widthPx, widthPx, preset.id);
      assert.equal(pixels.heightPx, heightPx, preset.id);
      assert.equal(pixels.dpi, 300, preset.id);
    }
  });

  it('covers every catalog preset id uniquely and maps filename slugs', () => {
    const ids = ALL_PRINT_EXPORT_PRESETS.map((preset) => preset.id);
    assert.equal(new Set(ids).size, ids.length);
    assert.equal(printExportFilenameSlug('18x24'), 'poster-18x24');
    assert.equal(printExportFilenameSlug('mug-11oz'), 'mug-11oz');
    assert.equal(printExportFilenameSlug('custom-unknown'), 'custom-unknown');
    assert.equal(findPrintExportPreset('24x36')?.label, 'Poster / Canvas 24×36');
  });

  it('builds product filenames with the print slug instead of raw pixels', () => {
    assert.equal(
      buildRollDownloadName({
        title: 'field-notes',
        seed: 'epsilon-seed',
        widthPx: 5400,
        heightPx: 7200,
        extension: 'png',
        printSlug: printExportFilenameSlug('18x24'),
        dpi: 300
      }),
      'traingles-field-notes-epsilon-seed-poster-18x24-300dpi.png'
    );
  });
});
