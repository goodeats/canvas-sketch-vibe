import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  EXPORT_WIDTH_MAX,
  EXPORT_WIDTH_MIN,
  ExportWidthError,
  generate,
  PrintSizeError,
  parseExportPixelWidth,
  parseRecipe,
  sizeSvg,
  svgAtPixelWidth
} from '../src/index.js';
import { exportRoll } from '../src/png.js';
import { renderPng } from '../src/render/render-png.js';
import { renderSvg } from '../src/render/render-svg.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const greenField = parseRecipe(
  JSON.parse(readFileSync(join(root, 'fixtures/recipes/v1/green-field.json'), 'utf8'))
);

describe('parseExportPixelWidth', () => {
  it('shares the 64–4096 bounds across callers', () => {
    expect(parseExportPixelWidth(undefined)).toBeUndefined();
    expect(parseExportPixelWidth(null)).toBeUndefined();
    expect(parseExportPixelWidth('  ')).toBeUndefined();
    expect(parseExportPixelWidth(512)).toBe(512);
    expect(parseExportPixelWidth('4096')).toBe(EXPORT_WIDTH_MAX);
    expect(() => parseExportPixelWidth(EXPORT_WIDTH_MIN - 1)).toThrow(ExportWidthError);
    expect(() => parseExportPixelWidth(EXPORT_WIDTH_MAX + 1)).toThrow(ExportWidthError);
    expect(() => parseExportPixelWidth('nope')).toThrow(ExportWidthError);
  });
});

describe('sizeSvg / svgAtPixelWidth', () => {
  it('rewrites width and height in either attribute order without a fragile adjacent regex', () => {
    const swapped = '<svg height="10" width="20" viewBox="0 0 20 10"><rect/></svg>';
    expect(sizeSvg(swapped, 40, 20)).toBe('<svg height="20" width="40" viewBox="0 0 20 10"><rect/></svg>');
    const engineLike =
      '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="50" viewBox="0 0 100 50"><rect/></svg>';
    expect(svgAtPixelWidth(engineLike, 200, 100, 50)).toContain('width="200"');
    expect(svgAtPixelWidth(engineLike, 200, 100, 50)).toContain('height="100"');
    expect(svgAtPixelWidth(engineLike, undefined, 100, 50)).toBe(engineLike);
    expect(svgAtPixelWidth(engineLike, 100, 100, 50)).toBe(engineLike);
  });
});

describe('exportRoll', () => {
  const scene = generate(greenField, 'export-roll-test');
  const canvasWidth = greenField.canvas.width;
  const canvasHeight = greenField.canvas.height;
  const storedPng = renderPng(renderSvg(scene));

  it('returns stored PNG bytes unchanged when width is omitted', () => {
    const artifact = exportRoll({
      canvasWidth,
      canvasHeight,
      storedPng,
      storedPngWidth: canvasWidth,
      format: 'png'
    })[0]!;
    expect(artifact.kind).toBe('png');
    expect(Buffer.compare(artifact.data as Buffer, storedPng)).toBe(0);
  });

  it('returns stored PNG bytes unchanged when width equals storedPngWidth', () => {
    const artifact = exportRoll({
      canvasWidth,
      canvasHeight,
      storedPng,
      storedPngWidth: canvasWidth,
      width: canvasWidth,
      format: 'png'
    })[0]!;
    expect(Buffer.compare(artifact.data as Buffer, storedPng)).toBe(0);
  });

  it('re-renders at a generic pixel width via the roll pin path', () => {
    const width = 128;
    const artifact = exportRoll({
      canvasWidth,
      canvasHeight,
      recipe: greenField,
      seed: 'export-roll-test',
      engineVersion: scene.engineVersion,
      rollId: 'roll-test',
      storedPng,
      storedPngWidth: canvasWidth,
      width,
      format: 'png'
    })[0]!;
    expect(artifact.widthPx).toBe(width);
    expect((artifact.data as Buffer).readUInt32BE(16)).toBe(width);
  });

  it('writes print PNG and real-unit SVG from one call', () => {
    const artifacts = exportRoll({
      scene,
      canvasWidth,
      canvasHeight,
      print: '8x10',
      printOptions: { dpi: 72 },
      format: 'both'
    });
    expect(artifacts.map((a) => a.kind)).toEqual(['png', 'svg']);
    expect(artifacts[0]!.print?.id).toBe('8x10');
    expect(String(artifacts[1]!.data)).toContain('width="8in"');
  });

  it('rasterizes Printful product masters at exact target pixels (no 1080×1920 upscale)', () => {
    for (const [id, widthPx, heightPx] of [
      ['sticker-5x5', 1500, 1500],
      ['mug-11oz', 2700, 1100],
      ['iphone-case', 1800, 3200]
    ] as const) {
      const artifact = exportRoll({
        scene,
        canvasWidth,
        canvasHeight,
        print: id,
        format: 'png'
      })[0]!;
      expect(artifact.widthPx).toBe(widthPx);
      expect(artifact.heightPx).toBe(heightPx);
      const png = artifact.data as Buffer;
      expect(png.readUInt32BE(16)).toBe(widthPx);
      expect(png.readUInt32BE(20)).toBe(heightPx);
    }
  });

  it('exports a 24×36 master SVG at exact trim pixels and keeps PNG under the host pixel cap', () => {
    const svg = exportRoll({
      scene,
      canvasWidth,
      canvasHeight,
      print: '24x36',
      format: 'svg'
    })[0]!;
    expect(svg.widthPx).toBe(7200);
    expect(svg.heightPx).toBe(10800);
    expect(String(svg.data)).toContain('width="24in"');
    expect(String(svg.data)).toContain('viewBox="0 0 7200 10800"');

    const png = exportRoll({
      scene,
      canvasWidth,
      canvasHeight,
      print: '24x36',
      format: 'png'
    })[0]!;
    expect(png.widthPx).toBe(7200);
    expect(png.heightPx).toBe(10800);
    expect((png.data as Buffer).readUInt32BE(16)).toBe(7200);
    expect((png.data as Buffer).readUInt32BE(20)).toBe(10800);
  });

  it('writes a plot SVG', () => {
    const artifact = exportRoll({
      scene,
      canvasWidth,
      canvasHeight,
      plot: true
    })[0]!;
    expect(artifact.kind).toBe('plot-svg');
    expect(String(artifact.data)).toContain('inkscape:groupmode="layer"');
  });

  it('rejects width outside the shared bounds', () => {
    expect(() =>
      exportRoll({
        scene,
        canvasWidth,
        canvasHeight,
        width: 32,
        format: 'png'
      })
    ).toThrow(ExportWidthError);
  });

  it('refuses oversized print PNG rasterization with a clear error while SVG still works', () => {
    expect(() =>
      exportRoll({
        scene,
        canvasWidth,
        canvasHeight,
        print: '24x36',
        printOptions: { dpi: 400 },
        format: 'png'
      })
    ).toThrow(PrintSizeError);

    const svg = exportRoll({
      scene,
      canvasWidth,
      canvasHeight,
      print: '24x36',
      printOptions: { dpi: 400 },
      format: 'svg'
    })[0]!;
    expect(svg.widthPx).toBe(9600);
    expect(svg.heightPx).toBe(14400);
  });
});
