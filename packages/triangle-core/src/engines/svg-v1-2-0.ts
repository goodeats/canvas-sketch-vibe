import type { Scene, SceneItem, SceneLayer } from '../scene.js';

/**
 * Frozen SVG renderer for engine 1.2.0. Groups non-default layers with opacity and mix-blend-mode.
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

function isDefaultLayer(layer: SceneLayer): boolean {
  return layer.opacity === 1 && layer.blend === 'normal';
}

function renderLayerItems(scene: Scene): string[] {
  if (!scene.layers) return scene.items.map(renderItem);

  const lines: string[] = [];
  for (const layer of scene.layers) {
    const polygons = scene.items.filter((item) => item.layer === layer.index).map(renderItem);
    if (polygons.length === 0) continue;
    if (isDefaultLayer(layer)) {
      lines.push(...polygons);
      continue;
    }
    lines.push(`<g opacity="${layer.opacity}" style="mix-blend-mode:${layer.blend}">`);
    lines.push(...polygons);
    lines.push('</g>');
  }
  return lines;
}

export function renderSvgV1_2_0(scene: Scene): string {
  const { width, height, background } = scene.canvas;
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`,
    `<rect width="${width}" height="${height}" fill="${background}"/>`,
    `<g stroke-linejoin="miter">`,
    ...renderLayerItems(scene),
    `</g>`,
    `</svg>`,
    ''
  ].join('\n');
}
