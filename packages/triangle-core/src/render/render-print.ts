import type { Scene } from '../scene.js';
import type { PrintSize } from './print-size.js';
import { renderSvg } from './render-svg.js';

export type PrintSvgUnit = 'physical' | 'pixel';

export interface PrintSvgOptions {
  /**
   * `physical` writes real units on the root (`width="18in"`), for SVG export.
   * `pixel` writes the outer pixel size, for rasterizing with `renderPng` at 1:1.
   */
  unit?: PrintSvgUnit;
}

function format(value: number): string {
  return String(Number(value.toFixed(4)));
}

function backgroundIsDark(background: string): boolean {
  const match = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(background.trim());
  if (!match) return false;
  const hex = match[1] ?? '';
  const full =
    hex.length === 3
      ? hex
          .split('')
          .map((part) => `${part}${part}`)
          .join('')
      : hex;
  const red = Number.parseInt(full.slice(0, 2), 16);
  const green = Number.parseInt(full.slice(2, 4), 16);
  const blue = Number.parseInt(full.slice(4, 6), 16);
  const luminance = (0.2126 * red + 0.7152 * green + 0.0722 * blue) / 255;
  return luminance < 0.5;
}

function cropMarkLines(size: PrintSize, background: string): string {
  if (!size.cropMarks || size.marginPx <= 0) return '';
  const color = backgroundIsDark(background) ? '#ffffff' : '#000000';
  const margin = size.marginPx;
  const right = margin + size.trimWidthPx;
  const bottom = margin + size.trimHeightPx;
  const length = margin;
  const lines: Array<[number, number, number, number]> = [
    // top-left
    [margin - length, margin, margin, margin],
    [margin, margin - length, margin, margin],
    // top-right
    [right, margin, right + length, margin],
    [right, margin - length, right, margin],
    // bottom-left
    [margin - length, bottom, margin, bottom],
    [margin, bottom, margin, bottom + length],
    // bottom-right
    [right, bottom, right + length, bottom],
    [right, bottom, right, bottom + length]
  ];
  return lines
    .map(
      ([x1, y1, x2, y2]) =>
        `<line x1="${format(x1)}" y1="${format(y1)}" x2="${format(x2)}" y2="${format(y2)}" stroke="${color}" stroke-width="1"/>`
    )
    .join('\n');
}

/**
 * Wrap the frozen engine's SVG in a print canvas: the art is fitted (contain) inside
 * the trim area, the recipe background extends through the bleed/mark margin, and
 * optional crop marks sit outside the trim. The stored scene and recipe are untouched.
 */
export function renderPrintSvg(scene: Scene, size: PrintSize, options: PrintSvgOptions = {}): string {
  const base = renderSvg(scene);
  const openEnd = base.indexOf('>');
  const closeStart = base.lastIndexOf('</svg>');
  const inner = base.slice(openEnd + 1, closeStart).trim();

  const canvas = scene.canvas;
  const scale = Math.min(size.trimWidthPx / canvas.width, size.trimHeightPx / canvas.height);
  const contentWidth = canvas.width * scale;
  const contentHeight = canvas.height * scale;
  const offsetX = size.marginPx + (size.trimWidthPx - contentWidth) / 2;
  const offsetY = size.marginPx + (size.trimHeightPx - contentHeight) / 2;

  const widthAttribute = options.unit === 'pixel' ? String(size.widthPx) : size.width;
  const heightAttribute = options.unit === 'pixel' ? String(size.heightPx) : size.height;
  const background = canvas.background;
  const marks = cropMarkLines(size, background);

  const lines = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${widthAttribute}" height="${heightAttribute}" viewBox="0 0 ${size.widthPx} ${size.heightPx}">`,
    `<rect width="${size.widthPx}" height="${size.heightPx}" fill="${background}"/>`,
    `<g transform="translate(${format(offsetX)} ${format(offsetY)}) scale(${format(scale)})">`,
    inner,
    '</g>',
    ...(marks ? [marks] : []),
    '</svg>',
    ''
  ];
  return lines.join('\n');
}
