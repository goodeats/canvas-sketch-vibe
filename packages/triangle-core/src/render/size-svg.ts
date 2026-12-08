/**
 * Rewrite the root `<svg>` display size. Frozen engines emit
 * `width` / `height` as double-quoted attributes on the opening tag (order may
 * vary after other transforms); `viewBox` stays in canvas pixels so the
 * composition is unchanged.
 */

export class SizeSvgError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SizeSvgError';
  }
}

const ROOT_SVG = /^<svg\b([^>]*)>/i;

function setAttr(attrs: string, name: 'width' | 'height', value: number): string {
  const pattern = new RegExp(`\\b${name}="[^"]*"`);
  const replacement = `${name}="${value}"`;
  if (pattern.test(attrs)) return attrs.replace(pattern, replacement);
  return `${attrs} ${replacement}`;
}

/** Set the root SVG `width` and `height` attributes; leave `viewBox` alone. */
export function sizeSvg(svg: string, width: number, height: number): string {
  if (!Number.isFinite(width) || width <= 0 || !Number.isFinite(height) || height <= 0) {
    throw new SizeSvgError('sizeSvg width and height must be positive numbers.');
  }
  const match = ROOT_SVG.exec(svg);
  if (!match?.[1] || match[0] === undefined) {
    throw new SizeSvgError('sizeSvg expected an <svg> root element.');
  }
  const attrs = setAttr(setAttr(match[1], 'width', width), 'height', height);
  return `<svg${attrs}>${svg.slice(match[0].length)}`;
}

/**
 * Scale the root SVG to a pixel width, keeping canvas aspect. No-op when `width`
 * is omitted or already equals the canvas width.
 */
export function svgAtPixelWidth(
  svg: string,
  width: number | undefined,
  canvasWidth: number,
  canvasHeight: number
): string {
  if (width === undefined || width === canvasWidth) return svg;
  const height = Math.max(1, Math.round((width * canvasHeight) / canvasWidth));
  return sizeSvg(svg, width, height);
}
