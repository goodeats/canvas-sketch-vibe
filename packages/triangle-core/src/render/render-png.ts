import { Resvg } from '@resvg/resvg-js';

/** Node-only (native rasterizer); import from `@canvas-sketch-vibe/triangle-core/png`. */
export function renderPng(svg: string, options: { width?: number } = {}): Buffer {
  const resvg = new Resvg(svg, {
    fitTo: options.width ? { mode: 'width', value: options.width } : { mode: 'original' },
    font: { loadSystemFonts: false },
  });
  return resvg.render().asPng();
}
