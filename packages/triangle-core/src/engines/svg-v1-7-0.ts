import type { Scene, SceneItem, SceneLayer } from '../scene.js';

/**
 * Frozen SVG renderer for engine 1.7.0 (same output as 1.6.0). Groups non-default layers with opacity and mix-blend-mode.
 * Item markup is pushed one string at a time (never spread) so a 200k-item scene stays within
 * V8's argument limit. Do not edit; a draw-string change is a new engine file.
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

function pushItems(lines: string[], items: readonly SceneItem[]): void {
  for (const item of items) lines.push(renderItem(item));
}

function renderLayerItems(scene: Scene, lines: string[]): void {
  if (!scene.layers) {
    pushItems(lines, scene.items);
    return;
  }

  const byLayer: string[][] = scene.layers.map(() => []);
  for (const item of scene.items) {
    const bucket = byLayer[item.layer];
    if (bucket) bucket.push(renderItem(item));
  }

  for (const layer of scene.layers) {
    const polygons = byLayer[layer.index];
    if (!polygons || polygons.length === 0) continue;
    if (isDefaultLayer(layer)) {
      for (const polygon of polygons) lines.push(polygon);
      continue;
    }
    lines.push(`<g opacity="${layer.opacity}" style="mix-blend-mode:${layer.blend}">`);
    for (const polygon of polygons) lines.push(polygon);
    lines.push('</g>');
  }
}

export function renderSvgV1_7_0(scene: Scene): string {
  const { width, height, background } = scene.canvas;
  const lines = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`,
    `<rect width="${width}" height="${height}" fill="${background}"/>`,
    `<g stroke-linejoin="miter">`
  ];
  renderLayerItems(scene, lines);
  lines.push(`</g>`, `</svg>`, '');
  return lines.join('\n');
}
