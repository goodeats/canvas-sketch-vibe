import type { DesignStackKind, StackEntry } from '../lab-design-stacks';
import { designLabel, readable } from './design-labels';

export type DesignStackSummary = {
  title: string;
  detail?: string;
  swatch?: string | null;
  opacity?: number;
};

function asString(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

function asNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

function paintSummary(entry: StackEntry, fallback: string): DesignStackSummary {
  const label = asString(entry.label);
  const basis = asString(entry.basis) ?? 'none';
  const color = asString(entry.color);
  const from = asString(entry.from);
  const opacity = asNumber(entry.opacity);
  let detail = designLabel(basis);
  let swatch: string | null | undefined;
  if (basis === 'defined' && color) {
    detail = color;
    swatch = color;
  } else if (basis === 'range' && from) {
    detail = `${from} → ${asString(entry.to) ?? ''}`;
    swatch = from;
  } else if (basis === 'none') {
    swatch = null;
  }
  if (entry.skip === true) detail += ' + skip';
  if (opacity !== undefined && opacity < 1) detail = `${detail} · ${Math.round(opacity * 100)}%`;
  return { title: label ?? fallback, detail, swatch, opacity };
}

export function summarizeDesignStackEntry(
  kind: DesignStackKind,
  entry: StackEntry,
  index: number
): DesignStackSummary {
  const label = asString(entry.label);

  switch (kind) {
    case 'fills':
      return paintSummary(entry, label ?? `Fill ${index + 1}`);
    case 'strokes':
      return paintSummary(entry, label ?? `Stroke ${index + 1}`);
    case 'layouts': {
      const style = asString(entry.style) ?? 'layout';
      let detail = readable(style);
      if (style === 'random') detail = `Random · ${entry.count ?? '?'}`;
      else if (style === 'grid') detail = `Grid · ${entry.rows ?? '?'}×${entry.columns ?? '?'}`;
      else if (style === 'tessellate') detail = `Tessellate · ${entry.columns ?? '?'} cols`;
      return { title: label ?? `Layout ${index + 1}`, detail };
    }
    case 'sizes': {
      const min = entry.min ?? '?';
      const max = entry.max ?? '?';
      const format = asString(entry.format) ?? 'percent';
      return {
        title: label ?? `Size ${index + 1}`,
        detail: min === max ? `${min}${format === 'percent' ? '%' : 'px'}` : `${min}–${max}`
      };
    }
    case 'palettes': {
      const colors = Array.isArray(entry.colors)
        ? entry.colors.filter((c): c is string => typeof c === 'string')
        : [];
      return {
        title: label ?? `Palette ${index + 1}`,
        detail: `${colors.length} color${colors.length === 1 ? '' : 's'}`,
        swatch: colors[0] ?? null
      };
    }
    case 'rotates': {
      const basis = asString(entry.basis) ?? 'rotate';
      let detail = designLabel(basis, true);
      if (basis === 'defined') detail = `${entry.value ?? 0}°`;
      else if (basis === 'random') detail = `Random ${entry.min ?? 0}–${entry.max ?? 360}`;
      return { title: label ?? `Rotate ${index + 1}`, detail };
    }
    case 'lines': {
      const width = entry.width;
      const detail =
        typeof width === 'object' && width !== null
          ? `${(width as { min?: unknown }).min}–${(width as { max?: unknown }).max}`
          : String(width ?? 1);
      return { title: label ?? `Line ${index + 1}`, detail };
    }
    case 'tones': {
      const mode = asString(entry.mode) ?? 'tone';
      return { title: label ?? `Tone ${index + 1}`, detail: `${readable(mode)} · ${entry.amount ?? '?'}` };
    }
    case 'placements': {
      const action = asString(entry.action) ?? 'placement';
      return { title: label ?? `Placement ${index + 1}`, detail: readable(action) };
    }
    case 'images': {
      const fit = asString((entry as { fit?: unknown }).fit) ?? 'cover';
      const uri = (entry as { source?: { uri?: unknown } }).source?.uri;
      const hasImage = typeof uri === 'string' && uri.length > 0;
      return { title: label ?? `Image ${index + 1}`, detail: hasImage ? readable(fit) : 'Empty' };
    }
  }
}
