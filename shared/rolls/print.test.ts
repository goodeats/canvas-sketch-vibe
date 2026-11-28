import assert from 'node:assert/strict';
import { describe, it } from 'vitest';
import { RollFeedInputError } from './feed.js';
import { printExportSuffix, readPrintExportQuery, resolvePrintExport } from './print.js';

describe('print export query', () => {
  it('returns null when no print option is present', () => {
    assert.equal(readPrintExportQuery(new URLSearchParams('width=512')), null);
  });

  it('reads size, dpi, bleed, and crop aliases', () => {
    const query = readPrintExportQuery(new URLSearchParams('size=18x24&dpi=300&bleed=1&crop-marks=true'));
    assert.deepEqual(query, { size: '18x24', dpi: '300', bleed: '1', crop: 'true' });
    assert.equal(readPrintExportQuery(new URLSearchParams('preset=a4'))?.size, 'a4');
    assert.equal(readPrintExportQuery(new URLSearchParams('print=8x10'))?.size, '8x10');
    assert.equal(readPrintExportQuery(new URLSearchParams('size=8x10&cropMarks=on'))?.crop, 'on');
  });

  it('resolves a physical size with bleed and crop marks', () => {
    const size = resolvePrintExport(readPrintExportQuery(new URLSearchParams('size=18x24&bleed=1&crop=1')));
    assert.ok(size);
    assert.equal(size.widthPx, 5475);
    assert.equal(size.heightPx, 7275);
    assert.equal(printExportSuffix(size), '18x24-300dpi-bleed-marks');
  });

  it('rejects print options without a size and bad flags', () => {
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
  });
});
