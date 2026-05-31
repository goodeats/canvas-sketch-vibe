import type { LayoutStyle, SketchParams } from './types.js';

export function isLayoutStyle(value: unknown): value is LayoutStyle {
  return value === 'random' || value === 'grid';
}

/** Triangle count: grid uses rows × columns; random uses triangleCount. */
export function resolveTriangleCount(params: SketchParams): number {
  if (params.layoutStyle === 'grid') {
    return Math.max(1, params.layoutRows) * Math.max(1, params.layoutColumns);
  }

  return Math.max(1, params.triangleCount);
}

/** Grid cell position in centered canvas coordinates (edges align with frame). */
export function resolveGridPosition(index: number, params: SketchParams): { x: number; y: number } {
  const rows = Math.max(1, params.layoutRows);
  const columns = Math.max(1, params.layoutColumns);
  const rowIndex = Math.floor(index / columns);
  const columnIndex = index % columns;

  const x =
    columns <= 1
      ? 0
      : -params.canvasWidth / 2 + (columnIndex / (columns - 1)) * params.canvasWidth;
  const y =
    rows <= 1
      ? 0
      : params.canvasHeight / 2 - (rowIndex / (rows - 1)) * params.canvasHeight;

  return { x, y };
}
