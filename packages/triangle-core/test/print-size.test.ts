import assert from 'node:assert/strict';
import { describe, it } from 'vitest';
import { generate, parseRecipe, renderPrintSvg, resolvePrintSize } from '../src/index.js';

const recipe = parseRecipe({
  schemaVersion: 1,
  name: 'print-test',
  canvas: { width: 1080, height: 1920, background: '#112233' },
  layers: [
    {
      designs: {
        layout: { style: 'random', count: 2 },
        size: { min: 20, max: 20, format: 'percent', basis: 'canvas-width' },
        palette: ['#ffffff'],
        fill: { basis: 'defined', color: '#ffffff' }
      }
    }
  ]
});

describe('print sizes', () => {
  it('maps inches at 300 DPI to the expected pixel dimensions', () => {
    const eightByTen = resolvePrintSize('8x10');
    assert.equal(eightByTen.widthPx, 2400);
    assert.equal(eightByTen.heightPx, 3000);
    assert.equal(eightByTen.width, '8in');
    assert.equal(eightByTen.height, '10in');
    assert.equal(eightByTen.id, '8x10');

    const elevenByFourteen = resolvePrintSize('11x14');
    assert.equal(elevenByFourteen.widthPx, 3300);
    assert.equal(elevenByFourteen.heightPx, 4200);

    const twelveByEighteen = resolvePrintSize('12x18');
    assert.equal(twelveByEighteen.widthPx, 3600);
    assert.equal(twelveByEighteen.heightPx, 5400);
    assert.equal(twelveByEighteen.width, '12in');
    assert.equal(twelveByEighteen.height, '18in');

    const sixteenByTwenty = resolvePrintSize('16x20');
    assert.equal(sixteenByTwenty.widthPx, 4800);
    assert.equal(sixteenByTwenty.heightPx, 6000);

    const eighteenByTwentyFour = resolvePrintSize('18x24');
    assert.equal(eighteenByTwentyFour.widthPx, 5400);
    assert.equal(eighteenByTwentyFour.heightPx, 7200);
    assert.equal(eighteenByTwentyFour.width, '18in');
    assert.equal(eighteenByTwentyFour.height, '24in');
    assert.equal(eighteenByTwentyFour.preset?.id, '18x24');

    const twentyFourByThirtySix = resolvePrintSize('24x36');
    assert.equal(twentyFourByThirtySix.widthPx, 7200);
    assert.equal(twentyFourByThirtySix.heightPx, 10800);
    assert.equal(twentyFourByThirtySix.width, '24in');
    assert.equal(twentyFourByThirtySix.height, '36in');

    const mug = resolvePrintSize('mug-11oz');
    assert.equal(mug.widthPx, 2700);
    assert.equal(mug.heightPx, 1100);

    const phoneCase = resolvePrintSize('iphone-case');
    assert.equal(phoneCase.widthPx, 1800);
    assert.equal(phoneCase.heightPx, 3200);

    const sticker = resolvePrintSize('sticker-5x5');
    assert.equal(sticker.widthPx, 1500);
    assert.equal(sticker.heightPx, 1500);
  });

  it('resolves custom inch and millimetre sizes', () => {
    const inches = resolvePrintSize([8.5, 11]);
    assert.equal(inches.widthPx, 2550);
    assert.equal(inches.heightPx, 3300);
    assert.equal(inches.width, '8.5in');
    assert.equal(inches.height, '11in');
    assert.equal(inches.preset, null);
    assert.equal(inches.id, 'custom-8.5x11in');

    const fromString = resolvePrintSize('8.5x11');
    assert.equal(fromString.widthPx, 2550);
    assert.equal(fromString.heightPx, 3300);

    const millimetres = resolvePrintSize([210, 297], { units: 'mm' });
    assert.equal(millimetres.widthPx, 2480);
    assert.equal(millimetres.heightPx, 3508);
    assert.equal(millimetres.width, '210mm');
    assert.equal(millimetres.height, '297mm');
    assert.equal(millimetres.units, 'mm');
    assert.equal(millimetres.id, 'custom-210x297mm');

    const fromMmString = resolvePrintSize('210x297mm');
    assert.equal(fromMmString.widthPx, 2480);
    assert.equal(fromMmString.heightPx, 3508);
  });

  it('swaps the trim for landscape orientation', () => {
    const landscapePreset = resolvePrintSize('18x24', { orientation: 'landscape' });
    assert.equal(landscapePreset.widthPx, 7200);
    assert.equal(landscapePreset.heightPx, 5400);
    assert.equal(landscapePreset.width, '24in');
    assert.equal(landscapePreset.height, '18in');
    assert.equal(landscapePreset.orientation, 'landscape');
    assert.equal(landscapePreset.preset?.id, '18x24');

    const landscapeCustom = resolvePrintSize([8, 10], { orientation: 'landscape' });
    assert.equal(landscapeCustom.widthPx, 3000);
    assert.equal(landscapeCustom.heightPx, 2400);
    assert.equal(landscapeCustom.id, 'custom-10x8in');
  });

  it('maps A-series millimetres at 300 DPI', () => {
    const a4 = resolvePrintSize('a4');
    assert.equal(a4.widthPx, 2480);
    assert.equal(a4.heightPx, 3508);
    assert.equal(a4.width, '210mm');
    assert.equal(a4.height, '297mm');

    const a3 = resolvePrintSize('a3');
    assert.equal(a3.widthPx, 3508);
    assert.equal(a3.heightPx, 4961);
  });

  it('adds 0.125 in of bleed or crop-mark margin on every side', () => {
    const bleed = resolvePrintSize('18x24', { bleed: true });
    assert.equal(bleed.widthPx, 5475);
    assert.equal(bleed.heightPx, 7275);
    assert.equal(bleed.width, '18.25in');

    const marks = resolvePrintSize('18x24', { cropMarks: true });
    assert.equal(marks.widthPx, 5475);
    assert.equal(marks.heightPx, 7275);

    const both = resolvePrintSize('18x24', { bleed: true, cropMarks: true });
    assert.equal(both.marginIn, 0.125);
    assert.equal(both.widthPx, 5475);

    const customMm = resolvePrintSize([210, 297], { units: 'mm', bleed: true });
    assert.equal(customMm.marginIn, 0.125);
    assert.equal(customMm.trimWidthPx, 2480);
    assert.equal(customMm.widthPx, 2555);
    assert.equal(customMm.heightPx, 3583);
  });

  it('honours DPI and gives a clear cap error above the canvas maximum', () => {
    const high = resolvePrintSize('18x24', { dpi: 600 });
    assert.equal(high.widthPx, 10800);
    assert.equal(high.heightPx, 14400);
    assert.throws(
      () => resolvePrintSize('18x24', { dpi: 1200 }),
      /needs 21600 × 28800 px.*cap is 20000 px per side/
    );
    assert.throws(
      () => resolvePrintSize([100, 100], { units: 'in' }),
      /needs 30000 × 30000 px.*cap is 20000 px per side/
    );
  });

  it('rejects an unknown preset, bad custom dimensions, and an out-of-range DPI', () => {
    assert.throws(() => resolvePrintSize('poster'), /unknown print size "poster"/);
    assert.throws(() => resolvePrintSize([0, 10]), /width must be a positive number/);
    assert.throws(() => resolvePrintSize('8x'), /unknown print size "8x"/);
    assert.throws(() => resolvePrintSize('8x10', { dpi: 0 }), /dpi must be an integer/);
    assert.throws(() => resolvePrintSize('8x10', { units: 'cm' as 'in' }), /units must be "in" or "mm"/);
    assert.throws(
      () => resolvePrintSize('8x10', { orientation: 'sideways' as 'portrait' }),
      /orientation must be "portrait" or "landscape"/
    );
  });
});

describe('print SVG', () => {
  const scene = generate(recipe, 'print-seed');
  const size = resolvePrintSize('18x24');

  it('writes real units on the root and keeps the pixel viewBox', () => {
    const svg = renderPrintSvg(scene, size);
    assert.match(svg, /width="18in" height="24in" viewBox="0 0 5400 7200"/);
  });

  it('uses pixel units for rasterizing', () => {
    const svg = renderPrintSvg(scene, size, { unit: 'pixel' });
    assert.match(svg, /width="5400" height="7200" viewBox="0 0 5400 7200"/);
  });

  it('extends the background through bleed and draws crop marks only when asked', () => {
    const plain = renderPrintSvg(scene, size);
    assert.doesNotMatch(plain, /<line /);

    const bleed = resolvePrintSize('18x24', { bleed: true });
    const bleedSvg = renderPrintSvg(scene, bleed);
    assert.match(bleedSvg, /viewBox="0 0 5475 7275"/);
    assert.match(bleedSvg, /<rect width="5475" height="7275" fill="#112233"\/>/);

    const marks = resolvePrintSize('18x24', { cropMarks: true });
    const marksSvg = renderPrintSvg(scene, marks);
    assert.equal(marksSvg.match(/<line /g)?.length, 8);
  });
});
