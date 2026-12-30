import { renderSurface } from '#surface-v2-22-0';
import type { Scene, SceneItem, SceneLayer, ScenePaint } from '../scene.js';
import { chevron, nested, regular } from './shapes-v2-22-0.js';

/**
 * Frozen SVG renderer for engine 2.22.0. When an item carries `paints`, each
 * paint is its own polygon, bottom to top, with fill-opacity or stroke-opacity
 * when that paint's opacity is not 1. Items without `paints` keep the 2.10.0
 * draw string (tessellate seam hairline with round joins, plus a per-layer
 * `clipPath` when a scene layer carries `clip`).
 * Do not edit; a draw-string change is a new engine file.
 */

/** Must match `TESSELLATE_SEAM_HAIRLINE_PX` in `v2-22-0.ts` (avoid importing generate). */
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

function renderPolygon(
  item: SceneItem,
  fill: string | null,
  stroke: string | null,
  lineWidth: number,
  opacity?: number
): string {
  const fillAttr = fill ?? 'none';
  const fillOpacity =
    fill !== null && opacity !== undefined && opacity !== 1 ? ` fill-opacity="${num(opacity)}"` : '';
  if (stroke === null) {
    return `<${geometry(item)} fill="${fillAttr}"${fillOpacity}/>`;
  }
  const strokeOpacity = opacity !== undefined && opacity !== 1 ? ` stroke-opacity="${num(opacity)}"` : '';
  const hairline =
    stroke !== null && fill !== null && stroke === fill && lineWidth === TESSELLATE_SEAM_HAIRLINE_PX;
  const join = hairline ? ' stroke-linejoin="round"' : '';
  return `<${geometry(item)} fill="${fillAttr}"${fillOpacity} stroke="${stroke}"${strokeOpacity} stroke-width="${num(lineWidth)}"${join}/>`;
}

function renderPaint(item: SceneItem, paint: ScenePaint): string {
  return renderPolygon(item, paint.fill, paint.stroke, paint.lineWidth, paint.opacity);
}

function renderItem(item: SceneItem): string {
  if (item.paints !== undefined) {
    return item.paints.map((paint) => renderPaint(item, paint)).join('\n');
  }
  const fill = item.fill ?? 'none';
  if (item.stroke === null) {
    return `<${geometry(item)} fill="${fill}"/>`;
  }
  const join = isSeamHairline(item) ? ' stroke-linejoin="round"' : '';
  return `<${geometry(item)} fill="${fill}" stroke="${item.stroke}" stroke-width="${num(item.lineWidth)}"${join}/>`;
}

function isDefaultLayer(layer: SceneLayer): boolean {
  return layer.opacity === 1 && layer.blend === 'normal';
}

function clipPathId(layerIndex: number): string {
  return `layer-${layerIndex}-frame`;
}

function pushItems(lines: string[], items: readonly SceneItem[]): void {
  for (const item of items) {
    const rendered = renderItem(item);
    if (rendered !== '') lines.push(rendered);
  }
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

function regionPath(region: NonNullable<SceneLayer['region']>, { width, height }: Scene['canvas']): string {
  const x = (v: number) => (width * v) / 100;
  const y = (v: number) => (height * v) / 100;
  const box = (left: number, top: number, right: number, bottom: number) =>
    `M${left} ${top}H${right}V${bottom}H${left}Z`;
  const outside = region.invert ? box(0, 0, width, height) : '';
  switch (region.shape) {
    case 'inset': {
      const m = region.margin;
      return outside + box(x(m), y(m), x(100 - m), y(100 - m));
    }
    case 'band':
      return (
        outside +
        (region.axis === 'x'
          ? box(x(region.start), 0, x(region.end), height)
          : box(0, y(region.start), width, y(region.end)))
      );
    case 'polygon':
      return `${outside}M${region.points.map(([a, b]) => `${x(a)} ${y(b)}`).join('L')}Z`;
    case 'circle':
    case 'ellipse': {
      const rx = region.shape === 'circle' ? (Math.min(width, height) * region.radius) / 100 : x(region.rx);
      const ry = region.shape === 'circle' ? rx : y(region.ry);
      const left = x(region.x) - rx;
      const right = x(region.x) + rx;
      const cy = y(region.y);
      const arc = `A${rx} ${ry} 0 1 0 `;
      return `${outside}M${left} ${cy}${arc}${right} ${cy}${arc}${left} ${cy}Z`;
    }
  }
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
    if (isDefaultLayer(layer) && layer.clip === undefined && !layer.region) {
      for (const polygon of polygons) lines.push(polygon);
      continue;
    }
    // Nest clips to intersect the region with any existing frame clip.
    if (layer.region) {
      const id = `region-${layer.index}`;
      lines.push(
        `<defs><clipPath id="${id}"><path clip-rule="evenodd" d="${regionPath(layer.region, scene.canvas)}"/></clipPath></defs>`
      );
      lines.push(`<g clip-path="url(#${id})">`);
    }
    lines.push(openLayerGroup(layer));
    for (const polygon of polygons) lines.push(polygon);
    lines.push('</g>');
    if (layer.region) lines.push('</g>');
  }
}

export function renderSvgV2_22_0(scene: Scene): string {
  const { width, height, background } = scene.canvas;
  const lines = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`,
    `<rect width="${width}" height="${height}" fill="${background}"/>`
  ];
  if (scene.layers) pushClipDefs(lines, scene.layers);
  lines.push(`<g stroke-linejoin="miter">`);
  renderLayerItems(scene, lines);
  lines.push(`</g>`, `</svg>`, '');
  const svg = lines.join('\n');
  return scene.surface ? renderSurface(svg, scene) : svg;
}

function geometry(item: SceneItem) {
  if (item.shape === 'triangle') return `polygon points="${trianglePoints(item)}"`;
  const angle = (item.rotation * Math.PI) / 180;
  const radius = item.size / Math.sqrt(3);
  const cos = radius * Math.cos(angle);
  const sin = radius * Math.sin(angle);
  // Transform coordinates before painting so stroke widths stay in canvas pixels.
  const point = (x: number, y: number) =>
    `${num(item.x + x * cos - y * sin)},${num(item.y + x * sin + y * cos)}`;
  switch (item.shape) {
    case nested.id:
      if (!item.params || !('count' in item.params)) throw new Error('Missing nested triangle parameters');
      return `path fill-rule="evenodd" d="${nested.toPath(item.params, point)}"`;
    case regular.id:
      if (!item.params || !('sides' in item.params)) throw new Error('Missing polygon parameters');
      return `path d="${regular.toPath(item.params, point)}"`;
    case chevron.id:
      if (!item.params || !('thickness' in item.params)) throw new Error('Missing chevron parameters');
      return `path d="${chevron.toPath(item.params, point)}"`;
  }
}
