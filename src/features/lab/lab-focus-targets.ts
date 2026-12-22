/**
 * Search vocabulary for the Lab find-a-control command palette.
 *
 * Field targets carry the `path` that is written to their `data-lab-path`
 * wrapper. UI-only anchors (the canvas section, a layer row, the seed field,
 * and Recipe JSON) carry an `anchor` instead.
 */

export const FOCUS_TARGET_GROUPS = [
  'Recent',
  'Selected layer',
  'Design',
  'Layers',
  'Canvas',
  'Engine',
  'Actions'
] as const;
export type FocusTargetGroup = (typeof FOCUS_TARGET_GROUPS)[number];

export type FocusTarget = {
  key: string;
  label: string;
  /** Recipe path on a Field wrapper. */
  path?: string;
  /** Non-Field UI anchor. */
  anchor?: string;
  /** A control to open when the requested field depends on a setting. */
  fallbackPath?: string;
  /** Browse / result grouping for the palette. */
  group?: FocusTargetGroup;
  /** Concise current-value hint (e.g. `palette-loop`). */
  hint?: string;
};

export type MatchFocusOptions = {
  /** 0-based selected layer. Bare words prefer this layer. Defaults to 0. */
  selectedLayerIndex?: number;
  /**
   * Max results. Defaults to 6 so existing callers and unit tests stay stable;
   * the command palette passes a higher limit for a scrollable list.
   */
  limit?: number;
};

type TargetSpec = FocusTarget & { aliases?: string[] };

type LayerFieldSpec = {
  label: string;
  path: string;
  fallback?: string;
  aliases?: string[];
  /** Empty-state / design grouping for selected-layer suggestions. */
  design?: boolean;
};

const GLOBAL_TARGETS: TargetSpec[] = [
  {
    key: 'canvas',
    label: 'Canvas',
    anchor: 'canvas',
    aliases: ['aspect ratio', 'aspect'],
    group: 'Canvas'
  },
  { key: 'name', label: 'Name', path: 'name', group: 'Canvas' },
  {
    key: 'background',
    label: 'Background',
    path: 'canvas.background',
    aliases: ['bg', 'color', 'colour'],
    group: 'Canvas'
  },
  { key: 'width', label: 'Canvas width', path: 'canvas.width', group: 'Canvas' },
  { key: 'height', label: 'Canvas height', path: 'canvas.height', group: 'Canvas' },
  {
    key: 'engine',
    label: 'Engine',
    path: 'engineVersion',
    aliases: ['engine version', 'version'],
    group: 'Engine'
  },
  { key: 'seed', label: 'Seed', anchor: 'seed', group: 'Engine' },
  {
    key: 'recipe-json',
    label: 'Recipe JSON',
    anchor: 'recipe-json',
    aliases: ['json', 'raw recipe'],
    group: 'Actions'
  }
];

const LAYER_FIELD_SPECS: LayerFieldSpec[] = [
  { label: 'name', path: 'name' },
  { label: 'opacity', path: 'opacity' },
  { label: 'blend', path: 'blend', aliases: ['blend mode'] },
  { label: 'frame', path: 'frame' },
  { label: 'frame x', path: 'frame.x', fallback: 'frame' },
  { label: 'frame y', path: 'frame.y', fallback: 'frame' },
  { label: 'frame width', path: 'frame.width', fallback: 'frame' },
  { label: 'frame height', path: 'frame.height', fallback: 'frame' },
  { label: 'frame units', path: 'frame.format', fallback: 'frame' },
  {
    label: 'layout',
    path: 'designs.layout.style',
    aliases: ['layout style', 'grid', 'tessellate'],
    design: true
  },
  { label: 'count', path: 'designs.layout.count', fallback: 'designs.layout.style' },
  { label: 'rows', path: 'designs.layout.rows', fallback: 'designs.layout.style' },
  { label: 'columns', path: 'designs.layout.columns', fallback: 'designs.layout.style' },
  { label: 'angle', path: 'designs.layout.angle', fallback: 'designs.layout.style' },
  { label: 'rotate', path: 'transform.rotate', aliases: ['rotation'], design: true },
  { label: 'size', path: 'designs.size.min', aliases: ['size min'], design: true },
  { label: 'size max', path: 'designs.size.max' },
  { label: 'size format', path: 'designs.size.format' },
  { label: 'size basis', path: 'designs.size.basis' },
  {
    label: 'palette',
    path: 'designs.palette',
    aliases: ['colors', 'colours', 'swatches', 'palette colors'],
    design: true
  },
  { label: 'image', path: 'designs.image', aliases: ['png', 'attach png', 'replace png'], design: true },
  { label: 'image fit', path: 'designs.image.fit', fallback: 'designs.image' },
  {
    label: 'tone',
    path: 'designs.tone',
    fallback: 'sections.tone',
    aliases: ['tone shift', 'enable tone'],
    design: true
  },
  { label: 'tone condition', path: 'designs.tone.when.match.type', fallback: 'sections.tone' },
  { label: 'hue min', path: 'designs.tone.when.match.min', fallback: 'sections.tone' },
  { label: 'hue max', path: 'designs.tone.when.match.max', fallback: 'sections.tone' },
  { label: 'tone targets', path: 'designs.tone.targets', fallback: 'sections.tone' },
  { label: 'tone mode', path: 'designs.tone.mode', fallback: 'sections.tone' },
  { label: 'tone amount', path: 'designs.tone.amount', fallback: 'sections.tone' },
  {
    label: 'placement',
    path: 'designs.placement.action',
    fallback: 'sections.placement',
    aliases: ['place', 'skip', 'retry'],
    design: true
  },
  { label: 'fill', path: 'designs.fill.basis', aliases: ['fill basis'], design: true },
  { label: 'fill color', path: 'designs.fill.color', fallback: 'designs.fill.basis' },
  { label: 'fill from', path: 'designs.fill.from', fallback: 'designs.fill.basis' },
  { label: 'fill to', path: 'designs.fill.to', fallback: 'designs.fill.basis' },
  { label: 'fill colors', path: 'designs.fill.colors', fallback: 'designs.fill.basis' },
  { label: 'stroke', path: 'designs.stroke.basis', aliases: ['stroke basis'], design: true },
  { label: 'stroke color', path: 'designs.stroke.color', fallback: 'designs.stroke.basis' },
  { label: 'stroke from', path: 'designs.stroke.from', fallback: 'designs.stroke.basis' },
  { label: 'stroke to', path: 'designs.stroke.to', fallback: 'designs.stroke.basis' },
  { label: 'line', path: 'designs.line.width', aliases: ['line width mode'], design: true },
  { label: 'line width', path: 'designs.line.width.value', fallback: 'designs.line.width' },
  { label: 'line min', path: 'designs.line.width.min', fallback: 'designs.line.width' },
  { label: 'line max', path: 'designs.line.width.max', fallback: 'designs.line.width' },
  { label: 'line format', path: 'designs.line.format' },
  { label: 'line basis', path: 'designs.line.basis' }
];

const MAX_TARGETS = 6;
/** Scrollable palette list; high enough for multi-layer secondary results. */
export const PALETTE_TARGET_LIMIT = 40;
const MAX_RECENTS = 5;

const EMPTY_SELECTED_FIELDS = LAYER_FIELD_SPECS.filter((field) => field.design);

function layerRowTarget(index: number): TargetSpec {
  const number = index + 1;
  return {
    key: `layer-${number}`,
    label: `Layer ${number}`,
    anchor: `layers.${index}`,
    aliases: ['row', `layer ${number} row`, `row ${number}`],
    group: 'Layers'
  };
}

function layerFieldTarget(
  index: number,
  field: LayerFieldSpec,
  options?: { selected?: boolean; shortLabel?: boolean }
): TargetSpec {
  const number = index + 1;
  const selected = options?.selected === true;
  const short = options?.shortLabel === true;
  const title = field.label.replace(/\b\w/g, (char) => char.toUpperCase());
  return {
    key: `layer-${number}-${field.label.replaceAll(' ', '-')}`,
    label: short ? title : `Layer ${number} ${field.label}`,
    path: `layers.${index}.${field.path}`,
    ...(field.fallback === undefined ? {} : { fallbackPath: `layers.${index}.${field.fallback}` }),
    aliases: field.aliases,
    group: selected ? (field.design ? 'Selected layer' : 'Design') : 'Layers'
  };
}

function clampLayerIndex(index: number | undefined, layerCount: number): number {
  if (layerCount <= 0) return 0;
  if (index === undefined || !Number.isFinite(index)) return 0;
  return Math.min(Math.max(Math.trunc(index), 0), layerCount - 1);
}

/** `layer 2`, `l2`, and `2` all address layer rows; a trailing word narrows the field. */
function parseLayerQuery(query: string): { number: number; rest: string } | null {
  const worded = /^(?:layer|l)\s*(\d+)(?:\s+(.+))?$/i.exec(query);
  if (worded) return { number: Number(worded[1]), rest: (worded[2] ?? '').trim() };
  const numeric = /^(\d+)(?:\s+(.+))?$/.exec(query);
  if (numeric) return { number: Number(numeric[1]), rest: (numeric[2] ?? '').trim() };
  return null;
}

function swatchTarget(query: string, index: number, selected?: boolean): TargetSpec | undefined {
  const match = /^(palette|fill colors?)\s+([1-9]\d*)$/i.exec(query);
  if (!match) return;
  const palette = match[1].toLowerCase() === 'palette';
  const number = Number(match[2]);
  if (!Number.isSafeInteger(number)) return;
  return layerFieldTarget(
    index,
    {
      label: `${palette ? 'palette' : 'fill color'} ${number}`,
      path: `${palette ? 'designs.palette' : 'designs.fill.colors'}.${number - 1}`,
      fallback: palette ? 'designs.palette' : 'designs.fill.basis'
    },
    { selected }
  );
}

function scoreTerm(query: string, term: string): number {
  const needle = query.toLowerCase();
  const haystack = term.toLowerCase();
  if (!needle) return 0;
  if (haystack === needle) return 100;
  const words = haystack.split(/[^a-z0-9]+/).filter(Boolean);
  if (words.includes(needle)) return 90;
  if (haystack.startsWith(needle)) return 80;
  if (words.some((word) => word.startsWith(needle))) return 70;
  if (haystack.includes(needle)) return 50;
  return 0;
}

function scoreTarget(query: string, target: TargetSpec): number {
  const terms = [target.label, target.key, ...(target.aliases ?? [])];
  return Math.max(...terms.map((term) => scoreTerm(query, term)));
}

function toTarget({ key, label, path, anchor, fallbackPath, group, hint }: TargetSpec): FocusTarget {
  return {
    key,
    label,
    ...(path === undefined ? {} : { path }),
    ...(anchor === undefined ? {} : { anchor }),
    ...(fallbackPath === undefined ? {} : { fallbackPath }),
    ...(group === undefined ? {} : { group }),
    ...(hint === undefined ? {} : { hint })
  };
}

function rank(query: string, targets: TargetSpec[], limit: number): FocusTarget[] {
  return targets
    .map((target, order) => ({ target, order, score: scoreTarget(query, target) }))
    .filter((entry) => entry.score > 0)
    .sort((left, right) => right.score - left.score || left.order - right.order)
    .slice(0, limit)
    .map((entry) => toTarget(entry.target));
}

function mergeUnique(primary: FocusTarget[], secondary: FocusTarget[], limit: number): FocusTarget[] {
  const seen = new Set(primary.map((target) => target.key));
  const merged = [...primary];
  for (const target of secondary) {
    if (seen.has(target.key)) continue;
    seen.add(target.key);
    merged.push(target);
    if (merged.length >= limit) break;
  }
  return merged.slice(0, limit);
}

/**
 * Suggest controls for `query`. A bare design word (`palette`, `fill`, `line`)
 * resolves to the selected layer first (layer 1 when nothing is selected), with
 * other layers as secondary results. Prefix with a layer (`layer 2 fill`,
 * `2 fill`, `l2 fill`) to address a specific layer. Layer numbers outside
 * 1..layerCount return no targets.
 */
export function matchFocusTargets(
  query: string,
  layerCount: number,
  options?: MatchFocusOptions
): FocusTarget[] {
  const needle = query.trim();
  if (!needle || layerCount < 0) return [];

  const limit = options?.limit ?? MAX_TARGETS;
  const selectedIndex = clampLayerIndex(options?.selectedLayerIndex, layerCount);

  const layered = parseLayerQuery(needle);
  if (layered) {
    if (layered.number < 1 || layered.number > layerCount) return [];
    const index = layered.number - 1;
    const selected = index === selectedIndex;
    const row = layerRowTarget(index);
    if (selected) row.group = 'Selected layer';
    if (!layered.rest) return [toTarget(row)];
    const swatch = swatchTarget(layered.rest, index, selected);
    if (swatch) return [toTarget(swatch)];
    const fields = LAYER_FIELD_SPECS.map((field) => layerFieldTarget(index, field, { selected }));
    return rank(layered.rest, [row, ...fields], limit);
  }

  // A bare "layer" is a row search; without this every layer-field label would
  // also match through its "Layer N ..." prefix.
  if (/^layers?$/i.test(needle)) {
    return rank(
      needle,
      Array.from({ length: layerCount }, (_, index) => {
        const row = layerRowTarget(index);
        if (index === selectedIndex) row.group = 'Selected layer';
        return row;
      }),
      limit
    );
  }

  const swatch = layerCount > 0 ? swatchTarget(needle, selectedIndex, true) : undefined;
  if (swatch) {
    const others =
      layerCount > 1
        ? Array.from({ length: layerCount }, (_, index) => index)
            .filter((index) => index !== selectedIndex)
            .map((index) => swatchTarget(needle, index, false))
            .filter((target): target is TargetSpec => target !== undefined)
            .map(toTarget)
        : [];
    return mergeUnique([toTarget(swatch)], others, limit);
  }

  const selectedFields =
    layerCount > 0
      ? LAYER_FIELD_SPECS.map((field) => layerFieldTarget(selectedIndex, field, { selected: true }))
      : [];
  const otherFields =
    layerCount > 1
      ? Array.from({ length: layerCount }, (_, index) => index)
          .filter((index) => index !== selectedIndex)
          .flatMap((index) => LAYER_FIELD_SPECS.map((field) => layerFieldTarget(index, field)))
      : [];
  const layerRows = Array.from({ length: layerCount }, (_, index) => {
    const row = layerRowTarget(index);
    if (index === selectedIndex) row.group = 'Selected layer';
    return row;
  });

  const primary = rank(needle, [...GLOBAL_TARGETS, ...layerRows, ...selectedFields], limit);
  const secondary = rank(needle, otherFields, limit);
  return mergeUnique(primary, secondary, limit);
}

/**
 * Browseable empty-state suggestions for the command palette: session recents,
 * selected-layer design shortcuts, layer rows, canvas, engine, and actions.
 */
export function emptyFocusSuggestions(
  layerCount: number,
  options?: {
    selectedLayerIndex?: number;
    recents?: FocusTarget[];
    maxRecents?: number;
  }
): FocusTarget[] {
  if (layerCount < 0) return [];
  const selectedIndex = clampLayerIndex(options?.selectedLayerIndex, layerCount);
  const maxRecents = options?.maxRecents ?? MAX_RECENTS;
  const recents = (options?.recents ?? [])
    .filter((target) => target.key)
    .slice(0, maxRecents)
    .map((target) => ({ ...toTarget(target), group: 'Recent' as const }));

  const selectedRow =
    layerCount > 0
      ? [
          toTarget({
            ...layerRowTarget(selectedIndex),
            group: 'Selected layer',
            label: `Layer ${selectedIndex + 1}`
          })
        ]
      : [];
  const selectedDesign =
    layerCount > 0
      ? EMPTY_SELECTED_FIELDS.map((field) =>
          toTarget(layerFieldTarget(selectedIndex, field, { selected: true, shortLabel: true }))
        )
      : [];

  const layers = Array.from({ length: layerCount }, (_, index) => toTarget(layerRowTarget(index)));
  const canvas = GLOBAL_TARGETS.filter((target) => target.group === 'Canvas').map(toTarget);
  const engine = GLOBAL_TARGETS.filter((target) => target.group === 'Engine').map(toTarget);
  const actions = GLOBAL_TARGETS.filter((target) => target.group === 'Actions').map(toTarget);

  const seen = new Set(recents.map((target) => target.key));
  const rest = [...selectedRow, ...selectedDesign, ...layers, ...canvas, ...engine, ...actions].filter(
    (target) => {
      if (seen.has(target.key)) return false;
      seen.add(target.key);
      return true;
    }
  );

  return [...recents, ...rest];
}

/** Read a nested draft value by dotted path (`layers.0.designs.fill.basis`). */
function readPath(root: unknown, path: string): unknown {
  let current: unknown = root;
  for (const part of path.split('.')) {
    if (current === null || current === undefined || typeof current !== 'object') return undefined;
    current = (current as Record<string, unknown>)[part];
  }
  return current;
}

function formatHint(value: unknown): string | undefined {
  if (value === null || value === undefined) return undefined;
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    const text = String(value).trim();
    return text || undefined;
  }
  if (Array.isArray(value)) {
    if (value.length === 0) return 'empty';
    if (value.every((entry) => typeof entry === 'string')) return `${value.length} colors`;
    return `${value.length} items`;
  }
  if (typeof value === 'object') {
    const record = value as Record<string, unknown>;
    if (typeof record.basis === 'string') return record.basis;
    if (typeof record.style === 'string') return record.style;
    if (typeof record.action === 'string') return record.action;
    if (typeof record.mode === 'string') return record.mode;
    if (record.width !== undefined) {
      if (typeof record.width === 'object' && record.width !== null) {
        const width = record.width as Record<string, unknown>;
        if (width.min !== undefined && width.max !== undefined) return `${width.min}–${width.max}`;
        if (width.value !== undefined) return String(width.value);
      }
      return String(record.width);
    }
    if (record.min !== undefined && record.max !== undefined) return `${record.min}–${record.max}`;
  }
  return undefined;
}

/**
 * Attach a short current-value hint for palette rows (Fill · palette-loop).
 * Pass seed / engineVersion for those anchors; recipe covers path targets.
 */
export function withFocusHints(
  targets: FocusTarget[],
  context: {
    recipe?: unknown;
    seed?: string;
    engineVersion?: string;
  }
): FocusTarget[] {
  return targets.map((target) => {
    if (target.hint) return target;
    if (target.anchor === 'seed' && context.seed) {
      return { ...target, hint: context.seed };
    }
    if (target.anchor === 'engine' || target.path === 'engineVersion') {
      return context.engineVersion ? { ...target, hint: context.engineVersion } : target;
    }
    if (!target.path || context.recipe === undefined) return target;
    const hint = formatHint(readPath(context.recipe, target.path));
    return hint ? { ...target, hint } : target;
  });
}

/** Display label with optional value hint for a palette row. */
export function focusTargetDisplay(target: FocusTarget): { title: string; hint?: string } {
  const hint = target.hint;
  if (!hint) return { title: target.label };
  // Prefer "Fill · palette-loop" when the label is already a short design name.
  if (!target.label.toLowerCase().startsWith('layer ')) {
    return { title: target.label, hint };
  }
  return { title: target.label, hint };
}

export type InspectorScope = 'piece' | 'layers';

export function focusScope(target: FocusTarget): InspectorScope | undefined {
  const value = target.path ?? target.anchor;
  if (!value || value === 'seed') return;
  return value.startsWith('layers.') ? 'layers' : 'piece';
}
