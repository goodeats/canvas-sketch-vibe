import { Resvg } from '@resvg/resvg-js';

/**
 * Node-only rasterizer (`@resvg/resvg-js`); import from `@canvas-sketch-vibe/triangle-core/png`
 * (barrel also re-exports `exportRoll`).
 *
 * Fidelity scope: historical identity is scene JSON + SVG text. PNG bytes are this rasterizer
 * applied to that SVG (locked in package-lock). Bumping resvg may change PNG bytes without an
 * engine bump; that is not an engine major. Do not treat PNG bytes as a frozen engine artifact.
 */
export function renderPng(svg: string, options: { width?: number } = {}): Buffer {
  const resvg = new Resvg(svg, {
    fitTo: options.width ? { mode: 'width', value: options.width } : { mode: 'original' },
    font: { loadSystemFonts: false }
  });
  return resvg.render().asPng();
}
