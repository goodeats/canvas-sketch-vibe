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
};

type TargetSpec = FocusTarget & { aliases?: string[] };

type LayerFieldSpec = {
  suffix: string;
  label: string;
  path: (index: number) => string;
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
  { suffix: 'name', label: 'name', path: (index) => `layers.${index}.name` },
  { suffix: 'opacity', label: 'opacity', path: (index) => `layers.${index}.opacity` },
  {
    suffix: 'blend',
    label: 'blend',
    path: (index) => `layers.${index}.blend`,
    aliases: ['blend mode']
  },
  {
    suffix: 'frame',
    label: 'frame',
    path: (index) => `layers.${index}.frame`,
    aliases: ['frame x', 'frame y', 'frame width', 'frame height', 'frame units']
  },
  {
    suffix: 'layout',
    label: 'layout',
    path: (index) => `layers.${index}.designs.layout.style`,
    aliases: ['layout style', 'grid', 'tessellate']
  },
  {
    suffix: 'rotate',
    label: 'rotate',
    path: (index) => `layers.${index}.transform.rotate`,
    aliases: ['rotation']
  },
  {
    suffix: 'size',
    label: 'size',
    path: (index) => `layers.${index}.designs.size.min`,
    aliases: ['size min', 'size max', 'size format', 'size basis']
  },
  {
    suffix: 'palette',
    label: 'palette',
    path: (index) => `layers.${index}.designs.palette`,
    aliases: ['colors', 'colours', 'swatches', 'palette colors']
  },
  {
    suffix: 'image',
    label: 'image',
    path: (index) => `layers.${index}.designs.image`,
    aliases: ['png', 'attach png', 'image fit']
  },
  {
    suffix: 'tone',
    label: 'tone',
    path: (index) => `layers.${index}.designs.tone`,
    aliases: ['tone shift']
  },
  {
    suffix: 'fill',
    label: 'fill',
    path: (index) => `layers.${index}.designs.fill.basis`,
    aliases: ['fill basis', 'fill color']
  },
  {
    suffix: 'stroke',
    label: 'stroke',
    path: (index) => `layers.${index}.designs.stroke.basis`,
    aliases: ['stroke basis', 'stroke color']
  },
  {
    suffix: 'line',
    label: 'line',
    path: (index) => `layers.${index}.designs.line.width`,
    aliases: ['line width', 'line format', 'line basis']
  }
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
    key: `layer-${number}-${field.suffix}`,
    label: `Layer ${number} ${field.label}`,
    path: field.path(index),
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

function toTarget({ key, label, path, anchor }: TargetSpec): FocusTarget {
  return {
    key,
    label,
    ...(path === undefined ? {} : { path }),
    ...(anchor === undefined ? {} : { anchor })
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

  const targets: TargetSpec[] = [
    ...GLOBAL_TARGETS,
    ...Array.from({ length: layerCount }, (_, index) => layerRowTarget(index)),
    ...(layerCount > 0 ? LAYER_FIELD_SPECS.map((field) => layerFieldTarget(0, field)) : [])
  ];
  return rank(needle, targets);
}
