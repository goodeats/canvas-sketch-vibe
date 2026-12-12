/**
 * Generated tab favicon: three random triangles in the triangle-core canvas style.
 * The SVG is a single self-contained string so the root loader can inline it as a
 * data URI once per document load. PWA/Home Screen icons stay static in `public/icons`.
 */

export type RandomFn = () => number;

const FAVICON_SIZE = 32;
const BACKGROUND = '#120f1c';
const PALETTE = ['#f25f5c', '#ffe066', '#70c1b3', '#247ba0', '#b5179e'];

/** Three loose anchors keep the mark readable at 16px without making it a fixed layout. */
const ANCHORS = [
  { x: 16, y: 9.5 },
  { x: 9.5, y: 21 },
  { x: 22.5, y: 21 }
] as const;

function num(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  return Object.is(rounded, -0) ? '0' : String(rounded);
}

function trianglePoints(cx: number, cy: number, radius: number, rotationDeg: number): string {
  const points: string[] = [];
  for (let vertex = 0; vertex < 3; vertex += 1) {
    const angle = ((rotationDeg + vertex * 120) * Math.PI) / 180;
    points.push(`${num(cx + radius * Math.sin(angle))},${num(cy - radius * Math.cos(angle))}`);
  }
  return points.join(' ');
}

/** `random` is injectable so tests (and future previews) can use a seeded stream. */
export function triangleFaviconSvg(random: RandomFn = Math.random): string {
  const polygons = ANCHORS.map((anchor) => {
    const cx = anchor.x + (random() - 0.5) * 3;
    const cy = anchor.y + (random() - 0.5) * 3;
    const side = 7 + random() * 5;
    const rotation = random() * 360;
    const color = PALETTE[Math.floor(random() * PALETTE.length)] ?? PALETTE[0];
    return `<polygon points="${trianglePoints(cx, cy, side / Math.sqrt(3), rotation)}" fill="${color}"/>`;
  });

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${FAVICON_SIZE}" height="${FAVICON_SIZE}" viewBox="0 0 ${FAVICON_SIZE} ${FAVICON_SIZE}">`,
    `<rect width="${FAVICON_SIZE}" height="${FAVICON_SIZE}" rx="7" fill="${BACKGROUND}"/>`,
    `<g stroke="${BACKGROUND}" stroke-width="1" stroke-linejoin="round">`,
    ...polygons,
    `</g>`,
    `</svg>`
  ].join('');
}

export function triangleFaviconDataUri(random: RandomFn = Math.random): string {
  return `data:image/svg+xml,${encodeURIComponent(triangleFaviconSvg(random))}`;
}
