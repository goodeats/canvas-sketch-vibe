import type { Scene, SceneItem } from '../scene.js';

/**
 * Frozen SVG renderer for engine 1.1.0. Independent of svg-v1-0-0.ts even when the bytes match.
 * Do not edit; a draw-string change is a new engine file.
 */

function num(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  return Object.is(rounded, -0) ? '0' : String(rounded);
}

function trianglePoints(item: SceneItem): string {
  const radius = item.size / Math.sqrt(3);
  const points: string[] = [];
  for (let vertex = 0; vertex < 3; vertex += 1) {
    const angle = ((item.rotation + vertex * 120) * Math.PI) / 180;
    points.push(`${num(item.x + radius * Math.sin(angle))},${num(item.y - radius * Math.cos(angle))}`);
  }
  return points.join(' ');
}

function renderItem(item: SceneItem): string {
  const fill = item.fill ?? 'none';
  const stroke = item.stroke === null ? '' : ` stroke="${item.stroke}" stroke-width="${num(item.lineWidth)}"`;
  return `<polygon points="${trianglePoints(item)}" fill="${fill}"${stroke}/>`;
}

export function renderSvgV1_1_0(scene: Scene): string {
  const { width, height, background } = scene.canvas;
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`,
    `<rect width="${width}" height="${height}" fill="${background}"/>`,
    `<g stroke-linejoin="miter">`,
    ...scene.items.map(renderItem),
    `</g>`,
    `</svg>`,
    ''
  ].join('\n');
}
