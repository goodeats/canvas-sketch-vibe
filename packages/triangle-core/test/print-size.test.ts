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

    const twelveByEighteen = resolvePrintSize('12x18');
    assert.equal(twelveByEighteen.widthPx, 3600);
    assert.equal(twelveByEighteen.heightPx, 5400);
    assert.equal(twelveByEighteen.width, '12in');
    assert.equal(twelveByEighteen.height, '18in');

    const eighteenByTwentyFour = resolvePrintSize('18x24');
    assert.equal(eighteenByTwentyFour.widthPx, 5400);
    assert.equal(eighteenByTwentyFour.heightPx, 7200);
    assert.equal(eighteenByTwentyFour.width, '18in');
    assert.equal(eighteenByTwentyFour.height, '24in');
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
  });

  it('honours DPI and gives a clear cap error above the canvas maximum', () => {
    const high = resolvePrintSize('18x24', { dpi: 600 });
    assert.equal(high.widthPx, 10800);
    assert.equal(high.heightPx, 14400);
    assert.throws(
      () => resolvePrintSize('18x24', { dpi: 1200 }),
      /needs 21600 × 28800 px.*cap is 20000 px per side/
    );
  });

  it('rejects an unknown preset and an out-of-range DPI', () => {
    assert.throws(() => resolvePrintSize('poster'), /unknown print size "poster"/);
    assert.throws(() => resolvePrintSize('8x10', { dpi: 0 }), /dpi must be an integer/);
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
