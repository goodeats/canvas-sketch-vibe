/**
 * Search vocabulary for the Lab type-to-focus composer.
 *
 * Field targets carry the `path` that is written to their `data-lab-path`
 * wrapper. UI-only anchors (the canvas section, a layer row, the seed field,
 * and Recipe JSON) carry an `anchor` instead.
 */

export type FocusTarget = {
  key: string;
  label: string;
  /** Recipe path on a Field wrapper. */
  path?: string;
  /** Non-Field UI anchor. */
  anchor?: string;
  /** A control to open when the requested field depends on a setting. */
  fallbackPath?: string;
};

type TargetSpec = FocusTarget & { aliases?: string[] };

type LayerFieldSpec = {
  label: string;
  path: string;
  fallback?: string;
  aliases?: string[];
};

const GLOBAL_TARGETS: TargetSpec[] = [
  {
    key: 'canvas',
    label: 'Canvas',
    anchor: 'canvas',
    aliases: ['aspect ratio', 'aspect']
  },
  { key: 'name', label: 'Name', path: 'name' },
  {
    key: 'background',
    label: 'Background',
    path: 'canvas.background',
    aliases: ['bg', 'color', 'colour']
  },
  { key: 'width', label: 'Canvas width', path: 'canvas.width' },
  { key: 'height', label: 'Canvas height', path: 'canvas.height' },
  {
    key: 'engine',
    label: 'Engine',
    path: 'engineVersion',
    aliases: ['engine version', 'version']
  },
  { key: 'seed', label: 'Seed', anchor: 'seed' },
  {
    key: 'recipe-json',
    label: 'Recipe JSON',
    anchor: 'recipe-json',
    aliases: ['json', 'raw recipe']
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
  { label: 'layout', path: 'designs.layout.style', aliases: ['layout style', 'grid', 'tessellate'] },
  { label: 'count', path: 'designs.layout.count', fallback: 'designs.layout.style' },
  { label: 'rows', path: 'designs.layout.rows', fallback: 'designs.layout.style' },
  { label: 'columns', path: 'designs.layout.columns', fallback: 'designs.layout.style' },
  { label: 'angle', path: 'designs.layout.angle', fallback: 'designs.layout.style' },
  { label: 'rotate', path: 'transform.rotate', aliases: ['rotation'] },
  { label: 'size', path: 'designs.size.min', aliases: ['size min'] },
  { label: 'size max', path: 'designs.size.max' },
  { label: 'size format', path: 'designs.size.format' },
  { label: 'size basis', path: 'designs.size.basis' },
  { label: 'palette', path: 'designs.palette', aliases: ['colors', 'colours', 'swatches', 'palette colors'] },
  { label: 'image', path: 'designs.image', aliases: ['png', 'attach png', 'replace png'] },
  { label: 'image fit', path: 'designs.image.fit', fallback: 'designs.image' },
  { label: 'tone', path: 'designs.tone', fallback: 'sections.tone', aliases: ['tone shift', 'enable tone'] },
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
    aliases: ['place', 'skip', 'retry']
  },
  { label: 'fill', path: 'designs.fill.basis', aliases: ['fill basis'] },
  { label: 'fill color', path: 'designs.fill.color', fallback: 'designs.fill.basis' },
  { label: 'fill from', path: 'designs.fill.from', fallback: 'designs.fill.basis' },
  { label: 'fill to', path: 'designs.fill.to', fallback: 'designs.fill.basis' },
  { label: 'fill colors', path: 'designs.fill.colors', fallback: 'designs.fill.basis' },
  { label: 'stroke', path: 'designs.stroke.basis', aliases: ['stroke basis'] },
  { label: 'stroke color', path: 'designs.stroke.color', fallback: 'designs.stroke.basis' },
  { label: 'stroke from', path: 'designs.stroke.from', fallback: 'designs.stroke.basis' },
  { label: 'stroke to', path: 'designs.stroke.to', fallback: 'designs.stroke.basis' },
  { label: 'line', path: 'designs.line.width', aliases: ['line width mode'] },
  { label: 'line width', path: 'designs.line.width.value', fallback: 'designs.line.width' },
  { label: 'line min', path: 'designs.line.width.min', fallback: 'designs.line.width' },
  { label: 'line max', path: 'designs.line.width.max', fallback: 'designs.line.width' },
  { label: 'line format', path: 'designs.line.format' },
  { label: 'line basis', path: 'designs.line.basis' }
];

const MAX_TARGETS = 6;

function layerRowTarget(index: number): TargetSpec {
  const number = index + 1;
  return {
    key: `layer-${number}`,
    label: `Layer ${number}`,
    anchor: `layers.${index}`,
    aliases: ['row', `layer ${number} row`, `row ${number}`]
  };
}

function layerFieldTarget(index: number, field: LayerFieldSpec): TargetSpec {
  const number = index + 1;
  return {
    key: `layer-${number}-${field.label.replaceAll(' ', '-')}`,
    label: `Layer ${number} ${field.label}`,
    path: `layers.${index}.${field.path}`,
    ...(field.fallback === undefined ? {} : { fallbackPath: `layers.${index}.${field.fallback}` }),
    aliases: field.aliases
  };
}

/** `layer 2`, `l2`, and `2` all address layer rows; a trailing word narrows the field. */
function parseLayerQuery(query: string): { number: number; rest: string } | null {
  const worded = /^(?:layer|l)\s*(\d+)(?:\s+(.+))?$/i.exec(query);
  if (worded) return { number: Number(worded[1]), rest: (worded[2] ?? '').trim() };
  const numeric = /^(\d+)(?:\s+(.+))?$/.exec(query);
  if (numeric) return { number: Number(numeric[1]), rest: (numeric[2] ?? '').trim() };
  return null;
}

function swatchTarget(query: string, index: number): TargetSpec | undefined {
  const match = /^(palette|fill colors?)\s+([1-9]\d*)$/i.exec(query);
  if (!match) return;
  const palette = match[1].toLowerCase() === 'palette';
  const number = Number(match[2]);
  if (!Number.isSafeInteger(number)) return;
  return layerFieldTarget(index, {
    label: `${palette ? 'palette' : 'fill color'} ${number}`,
    path: `${palette ? 'designs.palette' : 'designs.fill.colors'}.${number - 1}`,
    fallback: palette ? 'designs.palette' : 'designs.fill.basis'
  });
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

function toTarget({ key, label, path, anchor, fallbackPath }: TargetSpec): FocusTarget {
  return {
    key,
    label,
    ...(path === undefined ? {} : { path }),
    ...(anchor === undefined ? {} : { anchor }),
    ...(fallbackPath === undefined ? {} : { fallbackPath })
  };
}

function rank(query: string, targets: TargetSpec[]): FocusTarget[] {
  return targets
    .map((target, order) => ({ target, order, score: scoreTarget(query, target) }))
    .filter((entry) => entry.score > 0)
    .sort((left, right) => right.score - left.score || left.order - right.order)
    .slice(0, MAX_TARGETS)
    .map((entry) => toTarget(entry.target));
}

/**
 * Suggest controls for `query`. A bare design word (`palette`, `fill`, `line`)
 * resolves to the first layer; prefix it with a layer (`layer 2 fill`, `2 fill`,
 * `l2 fill`) to reach another layer. Layer numbers outside 1..layerCount return
 * no targets.
 */
export function matchFocusTargets(query: string, layerCount: number): FocusTarget[] {
  const needle = query.trim();
  if (!needle || layerCount < 0) return [];

  const layered = parseLayerQuery(needle);
  if (layered) {
    if (layered.number < 1 || layered.number > layerCount) return [];
    const index = layered.number - 1;
    const row = layerRowTarget(index);
    if (!layered.rest) return [toTarget(row)];
    const swatch = swatchTarget(layered.rest, index);
    if (swatch) return [toTarget(swatch)];
    const fields = LAYER_FIELD_SPECS.map((field) => layerFieldTarget(index, field));
    return rank(layered.rest, [row, ...fields]);
  }

  // A bare "layer" is a row search; without this every layer-field label would
  // also match through its "Layer N ..." prefix.
  if (/^layers?$/i.test(needle)) {
    return rank(
      needle,
      Array.from({ length: layerCount }, (_, index) => layerRowTarget(index))
    );
  }

  const swatch = layerCount > 0 ? swatchTarget(needle, 0) : undefined;
  if (swatch) return [toTarget(swatch)];

  const targets: TargetSpec[] = [
    ...GLOBAL_TARGETS,
    ...Array.from({ length: layerCount }, (_, index) => layerRowTarget(index)),
    ...(layerCount > 0 ? LAYER_FIELD_SPECS.map((field) => layerFieldTarget(0, field)) : [])
  ];
  return rank(needle, targets);
}
