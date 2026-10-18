import type { PaletteColor, SketchParams } from './types.js';

export function createPaletteColorId(): string {
  return `palette-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

/** Shorthand for tests and fixtures. */
export function paletteFromColors(colors: string[]): PaletteColor[] {
  return normalizePalette(colors, []);
}

export function createPaletteColor(
  color = '#ffffff',
  visible = true,
  id = createPaletteColorId()
): PaletteColor {
  return { id, color, visible };
}

export function normalizePaletteEntry(value: unknown, index: number): PaletteColor {
  if (typeof value === 'string') {
    return createPaletteColor(value, true, `palette-legacy-${index}`);
  }

  if (value && typeof value === 'object') {
    const record = value as Partial<PaletteColor>;
    const color = typeof record.color === 'string' ? record.color : '#ffffff';
    return {
      id: typeof record.id === 'string' && record.id.length > 0 ? record.id : `palette-legacy-${index}`,
      color,
      visible: record.visible !== false
    };
  }

  return createPaletteColor('#ffffff', true, `palette-legacy-${index}`);
}

export function normalizePalette(value: unknown, fallback: PaletteColor[]): PaletteColor[] {
  if (!Array.isArray(value) || value.length === 0) {
    return fallback.map((entry, index) => normalizePaletteEntry(entry, index));
  }

  return value.map((entry, index) => normalizePaletteEntry(entry, index));
}

export function visiblePaletteColors(palette: PaletteColor[]): PaletteColor[] {
  return palette.filter((entry) => entry.visible);
}

export function visiblePaletteColorStrings(palette: PaletteColor[]): string[] {
  return visiblePaletteColors(palette).map((entry) => entry.color);
}

export function resolvePrimaryPaletteColor(palette: PaletteColor[], fallback: string): string {
  return visiblePaletteColors(palette)[0]?.color ?? fallback;
}

/** Visible palette strings for fill/stroke sampling; falls back when none visible. */
export function paletteColorsForRender(params: SketchParams, fallbackColor: string): string[] {
  const visible = visiblePaletteColorStrings(params.palette);
  return visible.length > 0 ? visible : [fallbackColor];
}

export function updatePaletteEntry(
  palette: PaletteColor[],
  id: string,
  patch: Partial<Pick<PaletteColor, 'color' | 'visible'>>
): PaletteColor[] {
  return palette.map((entry) => (entry.id === id ? { ...entry, ...patch } : entry));
}

export function addPaletteColor(palette: PaletteColor[], color = '#ffffff'): PaletteColor[] {
  return [...palette, createPaletteColor(color)];
}

export function removePaletteColor(palette: PaletteColor[], id: string): PaletteColor[] {
  if (palette.length <= 1) {
    return palette;
  }
  return palette.filter((entry) => entry.id !== id);
}

export function reorderPaletteColor(
  palette: PaletteColor[],
  index: number,
  direction: -1 | 1
): PaletteColor[] {
  return movePaletteColor(palette, index, index + direction);
}

/** Move a palette entry from `fromIndex` to `toIndex` (insert semantics). */
export function movePaletteColor(
  palette: PaletteColor[],
  fromIndex: number,
  toIndex: number
): PaletteColor[] {
  if (
    fromIndex < 0 ||
    fromIndex >= palette.length ||
    toIndex < 0 ||
    toIndex >= palette.length ||
    fromIndex === toIndex
  ) {
    return palette;
  }
  const next = [...palette];
  const [entry] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, entry);
  return next;
}
