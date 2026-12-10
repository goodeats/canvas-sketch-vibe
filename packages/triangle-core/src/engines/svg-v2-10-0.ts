import type { Scene, SceneItem, SceneLayer } from '../scene.js';

/**
 * Frozen SVG renderer for engine 2.10.0. Same as 2.8.0 (tessellate seam hairline
 * with round joins, plus a per-layer SVG `clipPath` when a scene layer carries
 * `clip` for framed tessellate, PAT-122). Unframed tessellate and layers
 * without `clip` keep the 2.7.0 draw string. Lattice angle (PAT-124) is scene
 * geometry only; this renderer does not change.
 * Do not edit; a draw-string change is a new engine file.
 */

/** Must match `TESSELLATE_SEAM_HAIRLINE_PX` in `v2-10-0.ts` (avoid importing generate). */
const TESSELLATE_SEAM_HAIRLINE_PX = 0.5;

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

function isSeamHairline(item: SceneItem): boolean {
  return (
    item.stroke !== null &&
    item.fill !== null &&
    item.stroke === item.fill &&
    item.lineWidth === TESSELLATE_SEAM_HAIRLINE_PX
  );
}

function renderItem(item: SceneItem): string {
  const fill = item.fill ?? 'none';
  if (item.stroke === null) {
    return `<polygon points="${trianglePoints(item)}" fill="${fill}"/>`;
  }
  const join = isSeamHairline(item) ? ' stroke-linejoin="round"' : '';
  return `<polygon points="${trianglePoints(item)}" fill="${fill}" stroke="${item.stroke}" stroke-width="${num(item.lineWidth)}"${join}/>`;
}

function isDefaultLayer(layer: SceneLayer): boolean {
  return layer.opacity === 1 && layer.blend === 'normal';
}

function clipPathId(layerIndex: number): string {
  return `layer-${layerIndex}-frame`;
}

function pushItems(lines: string[], items: readonly SceneItem[]): void {
  for (const item of items) lines.push(renderItem(item));
}

function pushClipDefs(lines: string[], layers: readonly SceneLayer[]): void {
  const clipped = layers.filter((layer) => layer.clip !== undefined);
  if (clipped.length === 0) return;
  lines.push('<defs>');
  for (const layer of clipped) {
    const clip = layer.clip;
    if (clip === undefined) continue;
    lines.push(
      `<clipPath id="${clipPathId(layer.index)}"><rect x="${num(clip.x)}" y="${num(clip.y)}" width="${num(clip.width)}" height="${num(clip.height)}"/></clipPath>`
    );
  }
  lines.push('</defs>');
}

function openLayerGroup(layer: SceneLayer): string {
  const attrs: string[] = [];
  if (!isDefaultLayer(layer)) {
    attrs.push(`opacity="${layer.opacity}"`);
    attrs.push(`style="mix-blend-mode:${layer.blend}"`);
  }
  if (layer.clip !== undefined) {
    attrs.push(`clip-path="url(#${clipPathId(layer.index)})"`);
  }
  return `<g ${attrs.join(' ')}>`;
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
    if (isDefaultLayer(layer) && layer.clip === undefined) {
      for (const polygon of polygons) lines.push(polygon);
      continue;
    }
    lines.push(openLayerGroup(layer));
    for (const polygon of polygons) lines.push(polygon);
    lines.push('</g>');
  }
}

export function renderSvgV2_10_0(scene: Scene): string {
  const { width, height, background } = scene.canvas;
  const lines = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`,
    `<rect width="${width}" height="${height}" fill="${background}"/>`
  ];
  if (scene.layers) pushClipDefs(lines, scene.layers);
  lines.push(`<g stroke-linejoin="miter">`);
  renderLayerItems(scene, lines);
  lines.push(`</g>`, `</svg>`, '');
  return lines.join('\n');
}
