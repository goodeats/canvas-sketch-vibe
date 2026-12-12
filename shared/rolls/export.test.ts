import assert from 'node:assert/strict';
import { describe, it } from 'vitest';
import {
  buildRollDownloadName,
  contentDispositionHeader,
  createExportMetadata,
  EXPORT_BRAND_SLUG,
  embedSvgMetadata,
  exportSidecarJson,
  parseMetadataFlag,
  readStoredExportPreset,
  wantsAttachmentDownload
} from './export.js';
import { embedPngMetadata, pngHasTrainglesMetadata } from './png-metadata.js';

describe('export filename contract', () => {
  it('builds the branded deterministic name with seed and pixels', () => {
    assert.equal(
      buildRollDownloadName({
        title: 'field notes',
        seed: 'seed/1',
        widthPx: 1080,
        heightPx: 1920,
        extension: 'png'
      }),
      'traingles-field-notes-seed-1-1080x1920.png'
    );
  });

  it('prepends a custom prefix and print tokens, and omits dpi on scale exports', () => {
    assert.equal(
      buildRollDownloadName({
        title: 'night',
        seed: 'alpha',
        widthPx: 5475,
        heightPx: 7275,
        extension: 'png',
        prefix: 'Pat // studio',
        dpi: 300,
        bleed: true,
        marks: true
      }),
      'Pat-studio-traingles-night-alpha-5475x7275-300dpi-bleed-marks.png'
    );
    assert.equal(
      buildRollDownloadName({
        title: 'night',
        seed: 'alpha',
        widthPx: 2160,
        heightPx: 3840,
        extension: 'png'
      }),
      'traingles-night-alpha-2160x3840.png'
    );
  });

  it('omits the seed for public shares and adds plot', () => {
    assert.equal(
      buildRollDownloadName({
        title: 'field-notes',
        seed: null,
        widthPx: 1080,
        heightPx: 1920,
        extension: 'png'
      }),
      'traingles-field-notes-1080x1920.png'
    );
    assert.equal(
      buildRollDownloadName({
        title: 'grid',
        seed: 'beta',
        widthPx: 1080,
        heightPx: 1080,
        extension: 'svg',
        plot: true
      }),
      'traingles-grid-beta-1080x1080-plot.svg'
    );
  });

  it('sanitizes and caps long names', () => {
    const name = buildRollDownloadName({
      title: `${'very-long-title-'.repeat(20)}`,
      seed: 'seed',
      widthPx: 100,
      heightPx: 100,
      extension: 'png',
      prefix: 'prefix'
    });
    assert.ok(name.startsWith('prefix-traingles-'));
    assert.ok(name.endsWith('.png'));
    assert.ok(name.length <= 150);
    assert.match(name, /^[a-zA-Z0-9._-]+$/);
  });
});

describe('content disposition', () => {
  it('keeps display responses inline and downloads as attachment with filename*', () => {
    assert.equal(
      contentDispositionHeader('inline', 'traingles-roll-seed-100x100.png'),
      'inline; filename="traingles-roll-seed-100x100.png"'
    );
    assert.equal(
      contentDispositionHeader('attachment', 'traingles-roll-seed-100x100.png'),
      'attachment; filename="traingles-roll-seed-100x100.png"; filename*=UTF-8\'\'traingles-roll-seed-100x100.png'
    );
    assert.ok(wantsAttachmentDownload(new URLSearchParams('download=1')));
    assert.equal(wantsAttachmentDownload(new URLSearchParams('')), false);
  });
});

describe('export metadata', () => {
  it('embeds SVG metadata and builds a sidecar JSON body', () => {
    const payload = createExportMetadata({
      recipe: { name: 'demo' },
      seed: 'seed-1',
      engineVersion: '2.6.0',
      rollId: 'roll-1',
      exportedAt: '2026-01-01T00:00:00.000Z'
    });
    const svg = embedSvgMetadata('<svg width="1" height="1"></svg>', payload);
    assert.match(svg, /<metadata id="traingles-export">/);
    assert.match(svg, /seed-1/);
    const sidecar = JSON.parse(exportSidecarJson(payload));
    assert.equal(sidecar.rollId, 'roll-1');
    assert.equal(sidecar.engineVersion, '2.6.0');
  });

  it('embeds PNG tEXt/iTXt without changing the signature', async () => {
    // Minimal valid 1×1 PNG (black pixel).
    const png = Uint8Array.from(
      Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
        'base64'
      )
    );
    const payload = createExportMetadata({
      recipe: { name: 'x' },
      seed: 's',
      engineVersion: '2.6.0',
      rollId: null
    });
    const withMeta = embedPngMetadata(png, payload);
    assert.equal(pngHasTrainglesMetadata(withMeta), true);
    assert.equal(pngHasTrainglesMetadata(png), false);
    assert.deepEqual([...withMeta.slice(0, 8)], [...png.slice(0, 8)]);
  });

  it('parses metadata flags and restores a stored preset', () => {
    assert.equal(parseMetadataFlag(null), true);
    assert.equal(parseMetadataFlag('strip'), false);
    assert.equal(readStoredExportPreset(null).scale, 1);
    assert.equal(readStoredExportPreset(null).includeMetadata, true);
    assert.equal(EXPORT_BRAND_SLUG, 'traingles');
  });
});
