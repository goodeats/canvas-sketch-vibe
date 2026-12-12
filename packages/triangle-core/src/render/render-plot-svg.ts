import type { Scene, SceneItem } from '../scene.js';

/**
 * Plotter / print-separation SVG. Outlines only (no hatch fills): each triangle is
 * reduced to its three edges, grouped by ink colour. Within one ink, shared edges
 * are drawn once and the remaining edges are stitched into trails, then ordered
 * greedily by nearest endpoint to cut pen-up travel.
 *
 * V1 does not remove hidden lines, so overlapping layouts (random placement) show
 * stacked outlines. Grid and tessellate layouts are the intended audience.
 *
 * This renderer consumes a scene; it is deliberately not frozen per engine version.
 */
export interface PlotSvgOptions {
  /** Vertex/edge snap distance in canvas pixels. Default 0.01. */
  tolerance?: number;
  /** Visual stroke width in SVG user units. Default 1. */
  strokeWidth?: number;
  /**
   * Physical output width in inches. When set, the SVG `width`/`height` attributes
   * use inches while the `viewBox` keeps canvas pixels. If only one of widthIn /
   * heightIn is set, the other follows the canvas aspect ratio.
   */
  widthIn?: number;
  /** Physical output height in inches. See `widthIn`. */
  heightIn?: number;
}

const DEFAULT_TOLERANCE = 0.01;
const DEFAULT_STROKE_WIDTH = 1;

interface Point {
  x: number;
  y: number;
}

interface PlotEdge {
  a: string;
  b: string;
}

interface EndpointRef {
  path: number;
  end: 0 | 1;
  key: string;
}

function num(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  return Object.is(rounded, -0) ? '0' : String(rounded);
}

function positiveOption(value: number | undefined, fallback: number, name: string): number {
  if (value === undefined) return fallback;
  if (!Number.isFinite(value) || value <= 0) {
    throw new RangeError(`renderPlotSvg: ${name} must be a positive number`);
  }
  return value;
}

function triangleVertices(item: SceneItem): [Point, Point, Point] {
  const radius = item.size / Math.sqrt(3);
  const vertices: Point[] = [];
  for (let vertex = 0; vertex < 3; vertex += 1) {
    const angle = ((item.rotation + vertex * 120) * Math.PI) / 180;
    vertices.push({
      x: item.x + radius * Math.sin(angle),
      y: item.y - radius * Math.cos(angle)
    });
  }
  return [vertices[0]!, vertices[1]!, vertices[2]!];
}

/** Snap a vertex to a tolerance grid so independently generated neighbours share it. */
function pointKey(point: Point, tolerance: number): string {
  return `${Math.round(point.x / tolerance)},${Math.round(point.y / tolerance)}`;
}

function addAdjacent(adjacency: Map<string, number[]>, key: string, edge: number): void {
  const list = adjacency.get(key);
  if (list) list.push(edge);
  else adjacency.set(key, [edge]);
}

/**
 * Stitch unused edges into trails. At a branch, continue as straight as possible so
 * a tiling becomes long lines instead of short zigzags. Ties use the far point then
 * edge index, which keeps the output independent of Map iteration order.
 */
function decomposeTrails(edges: PlotEdge[], points: Map<string, Point>): string[][] {
  const adjacency = new Map<string, number[]>();
  edges.forEach((edge, index) => {
    addAdjacent(adjacency, edge.a, index);
    addAdjacent(adjacency, edge.b, index);
  });

  const used = new Uint8Array(edges.length);
  const trails: string[][] = [];

  for (let start = 0; start < edges.length; start += 1) {
    if (used[start]) continue;
    used[start] = 1;
    const first = edges[start]!;
    const trail = [first.a, first.b];
    let end = first.b;

    while (trail.length > 0) {
      const previous = trail[trail.length - 2] ?? end;
      const next = chooseNext(end, previous, edges, adjacency, used, points);
      if (next === -1) break;
      used[next] = 1;
      const edge = edges[next]!;
      end = edge.a === end ? edge.b : edge.a;
      trail.push(end);
    }

    trails.push(trail);
  }

  return trails;
}

function chooseNext(
  end: string,
  previous: string,
  edges: PlotEdge[],
  adjacency: Map<string, number[]>,
  used: Uint8Array,
  points: Map<string, Point>
): number {
  const candidates = adjacency.get(end);
  if (!candidates) return -1;
  const endPoint = points.get(end)!;
  const previousPoint = points.get(previous)!;
  const inX = endPoint.x - previousPoint.x;
  const inY = endPoint.y - previousPoint.y;
  const inLength = Math.hypot(inX, inY);

  let bestIndex = -1;
  let bestScore = -Infinity;
  let bestFar = '';

  for (const index of candidates) {
    if (used[index]) continue;
    const edge = edges[index]!;
    const far = edge.a === end ? edge.b : edge.a;
    if (far === end) continue;
    const farPoint = points.get(far)!;

    let score = 0;
    if (inLength > 0) {
      const outX = farPoint.x - endPoint.x;
      const outY = farPoint.y - endPoint.y;
      const outLength = Math.hypot(outX, outY);
      if (outLength > 0) score = (inX * outX + inY * outY) / (inLength * outLength);
    }

    const better =
      bestIndex === -1 ||
      score > bestScore + 1e-9 ||
      (Math.abs(score - bestScore) <= 1e-9 && (far < bestFar || (far === bestFar && index < bestIndex)));

    if (better) {
      bestIndex = index;
      bestScore = score;
      bestFar = far;
    }
  }

  return bestIndex;
}

function cellKey(x: number, y: number, cellSize: number): string {
  return `${Math.floor(x / cellSize)},${Math.floor(y / cellSize)}`;
}

function addEndpoint(
  buckets: Map<string, EndpointRef[]>,
  points: Map<string, Point>,
  cellSize: number,
  path: number,
  end: 0 | 1,
  key: string
): void {
  const point = points.get(key)!;
  const bucketKey = cellKey(point.x, point.y, cellSize);
  const ref: EndpointRef = { path, end, key };
  const bucket = buckets.get(bucketKey);
  if (bucket) bucket.push(ref);
  else buckets.set(bucketKey, [ref]);
}

function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function considerEndpoint(
  ref: EndpointRef,
  visited: Uint8Array,
  points: Map<string, Point>,
  current: Point,
  best: { path: number; end: 0 | 1; distance: number }
): void {
  if (visited[ref.path]) return;
  const candidate = points.get(ref.key)!;
  const nextDistance = distance(candidate, current);
  const closer =
    nextDistance < best.distance - 1e-9 ||
    (Math.abs(nextDistance - best.distance) <= 1e-9 &&
      (ref.path < best.path || (ref.path === best.path && ref.end < best.end)));
  if (best.path === -1 || closer) {
    best.path = ref.path;
    best.end = ref.end;
    best.distance = nextDistance;
  }
}

function nearestEndpoint(
  current: string,
  visited: Uint8Array,
  buckets: Map<string, EndpointRef[]>,
  points: Map<string, Point>,
  cellSize: number,
  bounds: { minX: number; maxX: number; minY: number; maxY: number }
): { path: number; end: 0 | 1 } | null {
  const currentPoint = points.get(current)!;
  const cx = Math.floor(currentPoint.x / cellSize);
  const cy = Math.floor(currentPoint.y / cellSize);
  const best: { path: number; end: 0 | 1; distance: number } = {
    path: -1,
    end: 0,
    distance: Number.POSITIVE_INFINITY
  };

  const maxRing = Math.max(
    Math.abs(cx - bounds.minX),
    Math.abs(cx - bounds.maxX),
    Math.abs(cy - bounds.minY),
    Math.abs(cy - bounds.maxY)
  );

  for (let ring = 0; ring <= maxRing; ring += 1) {
    if (best.path !== -1 && (ring - 1) * cellSize > best.distance) break;

    if (ring === 0) {
      for (const ref of buckets.get(`${cx},${cy}`) ?? []) {
        considerEndpoint(ref, visited, points, currentPoint, best);
      }
      continue;
    }

    for (let offset = -ring; offset <= ring; offset += 1) {
      for (const [x, y] of [
        [cx + offset, cy - ring],
        [cx + offset, cy + ring],
        [cx - ring, cy + offset],
        [cx + ring, cy + offset]
      ] as const) {
        for (const ref of buckets.get(`${x},${y}`) ?? []) {
          considerEndpoint(ref, visited, points, currentPoint, best);
        }
      }
    }
  }

  return best.path === -1 ? null : { path: best.path, end: best.end };
}

/** Greedy nearest-neighbour ordering of trails; either endpoint of a trail may come next. */
function orderTrails(
  trails: string[][],
  points: Map<string, Point>,
  canvas: { width: number; height: number }
): string[][] {
  if (trails.length <= 1) return trails;

  const cellSize = Math.max(
    1,
    Math.max(canvas.width, canvas.height) / Math.max(8, Math.ceil(Math.sqrt(trails.length)))
  );
  const buckets = new Map<string, EndpointRef[]>();
  let minX = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;

  trails.forEach((trail, index) => {
    const first = trail[0]!;
    const last = trail[trail.length - 1]!;
    for (const key of first === last ? [first] : [first, last]) {
      const point = points.get(key)!;
      const cellX = Math.floor(point.x / cellSize);
      const cellY = Math.floor(point.y / cellSize);
      if (cellX < minX) minX = cellX;
      if (cellX > maxX) maxX = cellX;
      if (cellY < minY) minY = cellY;
      if (cellY > maxY) maxY = cellY;
    }
    addEndpoint(buckets, points, cellSize, index, 0, first);
    if (last !== first) addEndpoint(buckets, points, cellSize, index, 1, last);
  });

  const visited = new Uint8Array(trails.length);
  const ordered: string[][] = [];

  // Deterministic first trail: the one whose nearer endpoint is smallest.
  let firstIndex = 0;
  let firstReverse = false;
  let firstStart = '';
  trails.forEach((trail, index) => {
    const head = trail[0]!;
    const tail = trail[trail.length - 1]!;
    const reverse = tail < head;
    const start = reverse ? tail : head;
    if (index === 0 || start < firstStart || (start === firstStart && index < firstIndex)) {
      firstIndex = index;
      firstReverse = reverse;
      firstStart = start;
    }
  });

  let current: string | undefined;
  for (let step = 0; step < trails.length; step += 1) {
    let index: number;
    let reverse: boolean;

    if (step === 0) {
      index = firstIndex;
      reverse = firstReverse;
    } else {
      const nearest = nearestEndpoint(current!, visited, buckets, points, cellSize, {
        minX,
        maxX,
        minY,
        maxY
      });
      if (nearest) {
        index = nearest.path;
        reverse = nearest.end === 1;
      } else {
        index = visited.indexOf(0);
        if (index === -1) break;
        reverse = false;
      }
    }

    const trail = trails[index]!;
    const oriented = reverse ? [...trail].reverse() : trail;
    ordered.push(oriented);
    visited[index] = 1;
    current = oriented[oriented.length - 1]!;
  }

  return ordered;
}

function pathData(trail: string[], points: Map<string, Point>): string | null {
  const unique = trail.filter((key, index) => index === 0 || key !== trail[index - 1]);
  if (unique.length < 2) return null;

  const closed = unique[0] === unique[unique.length - 1];
  const rendered = closed ? unique.slice(0, -1) : unique;
  if (rendered.length < 2 || (closed && rendered.length < 3)) return null;

  const first = points.get(rendered[0]!)!;
  const parts = [`M ${num(first.x)} ${num(first.y)}`];
  for (let index = 1; index < rendered.length; index += 1) {
    const point = points.get(rendered[index]!)!;
    parts.push(`L ${num(point.x)} ${num(point.y)}`);
  }
  if (closed) parts.push('Z');
  return parts.join(' ');
}

function layerId(color: string, used: Set<string>): string {
  const base =
    color
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'ink';
  let id = `ink-${base}`;
  let suffix = 2;
  while (used.has(id)) {
    id = `ink-${base}-${suffix}`;
    suffix += 1;
  }
  used.add(id);
  return id;
}

export function renderPlotSvg(scene: Scene, options: PlotSvgOptions = {}): string {
  const tolerance = positiveOption(options.tolerance, DEFAULT_TOLERANCE, 'tolerance');
  const strokeWidth = positiveOption(options.strokeWidth, DEFAULT_STROKE_WIDTH, 'strokeWidth');
  const { width, height } = scene.canvas;

  const points = new Map<string, Point>();
  const inks = new Map<string, Map<string, PlotEdge>>();

  for (const item of scene.items) {
    const inkSources =
      item.paints !== undefined
        ? item.paints.map((paint) => paint.stroke ?? paint.fill)
        : [item.stroke ?? item.fill];
    for (const source of inkSources) {
      const ink = source?.toLowerCase();
      if (!ink) continue;

      const vertices = triangleVertices(item).map((point) => {
        const key = pointKey(point, tolerance);
        if (!points.has(key)) points.set(key, point);
        return key;
      });

      let edges = inks.get(ink);
      if (!edges) {
        edges = new Map();
        inks.set(ink, edges);
      }

      for (let vertex = 0; vertex < 3; vertex += 1) {
        const a = vertices[vertex]!;
        const b = vertices[(vertex + 1) % 3]!;
        if (a === b) continue;
        const key = a < b ? `${a}|${b}` : `${b}|${a}`;
        if (!edges.has(key)) edges.set(key, { a, b });
      }
    }
  }

  let widthAttr = String(width);
  let heightAttr = String(height);
  if (options.widthIn !== undefined) {
    const widthIn = positiveOption(options.widthIn, width, 'widthIn');
    widthAttr = `${num(widthIn)}in`;
    const heightIn = options.heightIn;
    heightAttr =
      heightIn === undefined
        ? `${num((widthIn * height) / width)}in`
        : `${num(positiveOption(heightIn, height, 'heightIn'))}in`;
  } else if (options.heightIn !== undefined) {
    const heightIn = positiveOption(options.heightIn, height, 'heightIn');
    heightAttr = `${num(heightIn)}in`;
    widthAttr = `${num((heightIn * width) / height)}in`;
  }

  const lines = [
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" width="${widthAttr}" height="${heightAttr}" viewBox="0 0 ${width} ${height}">`
  ];

  const usedLayerIds = new Set<string>();
  for (const color of [...inks.keys()].sort()) {
    const edges = [...inks.get(color)!.values()];
    const trails = orderTrails(decomposeTrails(edges, points), points, scene.canvas);
    const paths: string[] = [];
    for (const trail of trails) {
      const d = pathData(trail, points);
      if (d) paths.push(`<path d="${d}"/>`);
    }
    if (paths.length === 0) continue;

    lines.push(
      `<g inkscape:groupmode="layer" inkscape:label="${color}" id="${layerId(color, usedLayerIds)}" fill="none" stroke="${color}" stroke-width="${num(strokeWidth)}" stroke-linecap="round" stroke-linejoin="round">`
    );
    lines.push(...paths);
    lines.push('</g>');
  }

  lines.push('</svg>', '');
  return lines.join('\n');
}
