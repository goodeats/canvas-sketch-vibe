import assert from 'node:assert/strict';
import { describe, it } from 'vitest';
import { RollFeedInputError } from './feed.js';
import { printExportSuffix, readPrintExportQuery, resolvePrintExport } from './print.js';

describe('print export query', () => {
  it('returns null when no print option is present', () => {
    assert.equal(readPrintExportQuery(new URLSearchParams('width=512')), null);
  });

  it('reads size, dpi, bleed, crop, units, and orientation aliases', () => {
    const query = readPrintExportQuery(
      new URLSearchParams('size=18x24&dpi=300&bleed=1&crop-marks=true&units=mm&orientation=landscape')
    );
    assert.deepEqual(query, {
      size: '18x24',
      units: 'mm',
      orientation: 'landscape',
      dpi: '300',
      bleed: '1',
      crop: 'true'
    });
    assert.equal(readPrintExportQuery(new URLSearchParams('preset=a4'))?.size, 'a4');
    assert.equal(readPrintExportQuery(new URLSearchParams('print=8x10'))?.size, '8x10');
    assert.equal(readPrintExportQuery(new URLSearchParams('size=8x10&cropMarks=on'))?.crop, 'on');
    assert.equal(readPrintExportQuery(new URLSearchParams('size=8x10&unit=in'))?.units, 'in');
    assert.equal(
      readPrintExportQuery(new URLSearchParams('size=8x10&orient=portrait'))?.orientation,
      'portrait'
    );
  });

  it('resolves a physical size with bleed and crop marks', () => {
    const size = resolvePrintExport(readPrintExportQuery(new URLSearchParams('size=18x24&bleed=1&crop=1')));
    assert.ok(size);
    assert.equal(size.widthPx, 5475);
    assert.equal(size.heightPx, 7275);
    assert.equal(printExportSuffix(size), '18x24-300dpi-bleed-marks');
  });

  it('resolves custom sizes, units, and orientation through the shared normalizer', () => {
    const inches = resolvePrintExport(readPrintExportQuery(new URLSearchParams('size=8.5x11&units=in')));
    assert.ok(inches);
    assert.equal(inches.widthPx, 2550);
    assert.equal(inches.heightPx, 3300);
    assert.equal(inches.id, 'custom-8.5x11in');
    assert.equal(printExportSuffix(inches), 'custom-8.5x11in-300dpi');

    const landscapeMm = resolvePrintExport(
      readPrintExportQuery(new URLSearchParams('size=210x297&units=mm&orientation=landscape&dpi=300'))
    );
    assert.ok(landscapeMm);
    assert.equal(landscapeMm.widthPx, 3508);
    assert.equal(landscapeMm.heightPx, 2480);
    assert.equal(landscapeMm.width, '297mm');
    assert.equal(printExportSuffix(landscapeMm), 'custom-297x210mm-300dpi-landscape');
  });

  it('rejects print options without a size and bad flags, units, or orientation', () => {
    assert.throws(
      () => resolvePrintExport({ size: null, dpi: '300', bleed: null, crop: null }),
      RollFeedInputError
    );
    assert.throws(
      () => resolvePrintExport({ size: '8x10', dpi: null, bleed: 'maybe', crop: null }),
      /bleed must be true or false/
    );
    assert.throws(
      () => resolvePrintExport({ size: 'poster', dpi: null, bleed: null, crop: null }),
      /unknown print size "poster"/
    );
    assert.throws(
      () => resolvePrintExport({ size: '8x10', units: 'cm', dpi: null, bleed: null, crop: null }),
      /units must be in or mm/
    );
    assert.throws(
      () =>
        resolvePrintExport({
          size: '8x10',
          orientation: 'sideways',
          dpi: null,
          bleed: null,
          crop: null
        }),
      /orientation must be portrait or landscape/
    );
  });
});
