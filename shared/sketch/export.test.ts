import assert from 'node:assert/strict';
import { test } from 'vitest';
import { mergeExportSettings, resolveExportPixelSize } from './export.js';

test('resolveExportPixelSize uses frame dimensions in frame mode', () => {
  const settings = mergeExportSettings({ dimensionMode: 'frame' });
  const size = resolveExportPixelSize(settings, 1080, 1920);

  assert.equal(size.pixelWidth, 1080);
  assert.equal(size.pixelHeight, 1920);
});

test('resolveExportPixelSize converts business card inches at 300 PPI', () => {
  const settings = mergeExportSettings({
    dimensionMode: 'preset',
    preset: 'business-card',
    pixelsPerInch: 300,
    bleed: 0,
    orientation: 'landscape'
  });
  const size = resolveExportPixelSize(settings, 1080, 1920);

  assert.equal(size.pixelWidth, 1050);
  assert.equal(size.pixelHeight, 600);
});

test('resolveExportPixelSize includes bleed in output pixels', () => {
  const settings = mergeExportSettings({
    dimensionMode: 'preset',
    preset: 'business-card',
    pixelsPerInch: 300,
    bleed: 0.125,
    orientation: 'landscape'
  });
  const size = resolveExportPixelSize(settings, 1080, 1920);

  assert.equal(size.pixelWidth, 1125);
  assert.equal(size.pixelHeight, 675);
});
