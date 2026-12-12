import { ITEM_BUDGET } from '../recipe/parse-recipe.js';
import type { RecipeV1Input } from '../recipe/schema-v1.js';
import { validateRecipe } from '../recipe/validate-recipe.js';

/**
 * Convert a legacy editor sketch (`sketches/*.json`) into a `triangle-core` recipe.
 *
 * Pure TypeScript with no Node imports so the browser can use it too. Legacy features the
 * recipe schema cannot express are dropped or approximated with a named warning; only a
 * document that cannot produce a schema-valid recipe returns `ok: false`.
 */

export interface SketchImportWarning {
  /** Stable machine-readable code (`dropped-param`, `gradient-background-flattened`, …). */
  code: string;
  /** Where the loss happened, e.g. `layers[0].fillBasis` or `params.depthMin`. */
  path: string;
  message: string;
}

export type SketchImportResult =
  | { ok: true; recipe: RecipeV1Input; warnings: SketchImportWarning[] }
  | { ok: false; reason: string; warnings: SketchImportWarning[] };

type LegacyRecord = Record<string, unknown>;
type WarningSink = (code: string, path: string, message: string) => void;
type RotationValue = number | Compass;

const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;
const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const;
type Compass = (typeof COMPASS)[number];
const COMPASS_SET = new Set<string>(COMPASS);

const LEGACY_TYPES = [
  'triangleField',
  'layeredTriangleField',
  'burstTriangleField',
  'bandsTriangleField',
  'imageTriangleMosaic'
] as const;
type LegacyType = (typeof LEGACY_TYPES)[number];
const LEGACY_TYPE_SET = new Set<string>(LEGACY_TYPES);

const GROUPS = ['layout', 'palette', 'size', 'fill', 'stroke', 'line', 'rotate'] as const;
type Group = (typeof GROUPS)[number];

const GROUP_KEYS: Record<Group, readonly string[]> = {
  layout: ['layoutStyle', 'layoutRows', 'layoutColumns', 'triangleCount', 'placementMode', 'bandCount'],
  palette: ['palette'],
  size: ['sizeMin', 'sizeMax', 'sizeFormat', 'sizeBasis', 'spread'],
  fill: ['fillBasis', 'fillColor', 'opacityMin', 'opacityMax'],
  stroke: ['strokeBasis', 'strokeColor'],
  line: ['lineWidth', 'lineFormat', 'lineBasis'],
  rotate: ['rotateBasis', 'rotationValue', 'rotationRange', 'rotations', 'tiltRange', 'depthMin', 'depthMax']
};

const SKETCH_LEVEL_KEYS = [
  'canvasWidth',
  'canvasHeight',
  'backgroundTop',
  'backgroundBottom',
  'accentColor',
  'ambientLight',
  'keyLightIntensity',
  'fillLightIntensity',
  'fogNear',
  'fogFar',
  'driftSpeed'
] as const;

/** Legacy params with no recipe equivalent because they describe the 3D preview. */
const THREE_D_PARAMS = [
  'depthMin',
  'depthMax',
  'tiltRange',
  'opacityMin',
  'opacityMax',
  'ambientLight',
  'keyLightIntensity',
  'fillLightIntensity',
  'driftSpeed',
  'fogNear',
  'fogFar',
  'accentColor'
] as const;

const KNOWN_PARAMS = new Set<string>([
  'canvasWidth',
  'canvasHeight',
  'triangleCount',
  'layoutStyle',
  'layoutRows',
  'layoutColumns',
  'sizeMin',
  'sizeMax',
  'sizeFormat',
  'sizeBasis',
  'spread',
  'rotateBasis',
  'rotationValue',
  'rotationRange',
  'rotations',
  'palette',
  'fillBasis',
  'fillColor',
  'strokeBasis',
  'strokeColor',
  'lineWidth',
  'lineFormat',
  'lineBasis',
  'backgroundTop',
  'backgroundBottom',
  'placementMode',
  'bandCount',
  'templateExampleId',
  ...THREE_D_PARAMS
]);

const DEFAULT_ROTATIONS: RotationValue[] = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

interface LegacyDefaults {
  canvasWidth: number;
  canvasHeight: number;
  triangleCount: number;
  layoutStyle: string;
  layoutRows: number;
  layoutColumns: number;
  sizeMin: number;
  sizeMax: number;
  sizeFormat: string;
  sizeBasis: string;
  spread: number;
  rotateBasis: string;
  rotationValue: number;
  rotationRange: number;
  rotations: RotationValue[];
  palette: string[];
  fillBasis: string;
  fillColor: string;
  strokeBasis: string;
  strokeColor: string;
  lineWidth: number;
  lineFormat: string;
  lineBasis: string;
  backgroundTop: string;
  backgroundBottom: string;
  accentColor: string;
  placementMode: string;
  bandCount: number;
}

// Copied small constants from shared/sketch/defaults.ts — core must stay standalone.
function legacyDefaults(type: LegacyType): LegacyDefaults {
  const base: LegacyDefaults = {
    canvasWidth: 1080,
    canvasHeight: 1920,
    triangleCount: 72,
    layoutStyle: 'random',
    layoutRows: 8,
    layoutColumns: 9,
    sizeMin: 2,
    sizeMax: 5,
    sizeFormat: 'percent',
    sizeBasis: 'canvasHeight',
    spread: 1,
    rotateBasis: 'random',
    rotationValue: 0,
    rotationRange: 360,
    rotations: [...DEFAULT_ROTATIONS],
    palette: ['#f25f5c', '#ffe066', '#70c1b3', '#247ba0', '#b5179e'],
    fillBasis: 'paletteLoop',
    fillColor: '#90caf9',
    strokeBasis: 'defined',
    strokeColor: '#0f172a',
    lineWidth: 0,
    lineFormat: 'percent',
    lineBasis: 'size',
    backgroundTop: '#2c1d53',
    backgroundBottom: '#120f1c',
    accentColor: '#ffd6a5',
    placementMode: 'scatter',
    bandCount: 5
  };

  if (type === 'burstTriangleField') {
    return {
      ...base,
      triangleCount: 96,
      layoutColumns: 12,
      sizeMin: 1.5,
      sizeMax: 7,
      spread: 0.9,
      palette: ['#ff006e', '#ffbe0b', '#3a86ff', '#8338ec', '#fb5607'],
      fillColor: '#4cc9f0',
      backgroundTop: '#3d1458',
      backgroundBottom: '#15091c',
      accentColor: '#ffe066',
      placementMode: 'burst'
    };
  }

  if (type === 'bandsTriangleField') {
    return {
      ...base,
      triangleCount: 78,
      layoutRows: 6,
      layoutColumns: 13,
      sizeMin: 1.25,
      sizeMax: 5.5,
      rotationRange: 280,
      palette: ['#111111', '#f94144', '#f8961e', '#f9c74f', '#90be6d', '#577590'],
      fillColor: '#7aa6ff',
      backgroundTop: '#f3efe2',
      backgroundBottom: '#d9d1c2',
      accentColor: '#ffffff',
      placementMode: 'bands',
      bandCount: 6
    };
  }

  if (type === 'imageTriangleMosaic') {
    return {
      ...base,
      triangleCount: 432,
      layoutStyle: 'grid',
      layoutRows: 24,
      layoutColumns: 18,
      sizeMin: 1.8,
      sizeMax: 2.2,
      rotateBasis: 'visibleLoop',
      rotations: [0, 60, 120, 180, 240, 300],
      palette: ['#ffffff'],
      fillBasis: 'pixel',
      strokeColor: '#0f172a',
      lineWidth: 0.15,
      backgroundTop: '#1e1e1e',
      backgroundBottom: '#1e1e1e',
      accentColor: '#ffffff',
      fillColor: '#888888',
      bandCount: 1
    };
  }

  if (type === 'layeredTriangleField') {
    return {
      ...base,
      triangleCount: 88,
      layoutColumns: 11,
      sizeMin: 1.25,
      sizeMax: 6.25,
      spread: 1.05,
      palette: ['#f72585', '#b5179e', '#7209b7', '#4cc9f0', '#ffd166', '#fb8500'],
      fillColor: '#4cc9f0',
      backgroundTop: '#31235f',
      accentColor: '#ffd166'
    };
  }

  return base;
}

function isRecord(value: unknown): value is LegacyRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function warnInvalid(ctx: WarningSink, path: string, expected: string): void {
  ctx('invalid-value', path, `expected ${expected}; using the legacy default instead`);
}

function numeric(ctx: WarningSink, value: unknown, fallback: number, path: string): number {
  if (isFiniteNumber(value)) return value;
  if (value !== undefined) warnInvalid(ctx, path, 'a finite number');
  return fallback;
}

function integer(
  ctx: WarningSink,
  value: unknown,
  fallback: number,
  min: number,
  max: number,
  path: string
): number {
  const parsed = numeric(ctx, value, fallback, path);
  return Math.min(max, Math.max(min, Math.round(parsed)));
}

function hexOr(ctx: WarningSink, value: unknown, fallback: string, path: string): string {
  if (typeof value === 'string' && HEX_COLOR.test(value)) return value;
  if (value !== undefined) warnInvalid(ctx, path, 'a #rrggbb color');
  return fallback;
}

function enumOr<T extends string>(
  ctx: WarningSink,
  value: unknown,
  allowed: readonly T[],
  fallback: T,
  path: string,
  code = 'invalid-value'
): T {
  if (typeof value === 'string' && (allowed as readonly string[]).includes(value)) return value as T;
  if (value !== undefined) {
    ctx(code, path, `unsupported value ${JSON.stringify(value)}; using ${fallback}`);
  }
  return fallback;
}

/** Mirror shared/sketch/utils.ts `mergeSketchParams` where it matters for the recipe. */
function mergeLegacyParams(type: LegacyType, incoming: LegacyRecord): LegacyRecord {
  const defaults = legacyDefaults(type);
  const merged: LegacyRecord = { ...defaults, ...incoming };
  // Pre-sizeFormat sketches stored pixel values, not percentages.
  if (incoming.sizeFormat === undefined) merged.sizeFormat = 'pixel';
  if (incoming.layoutStyle === undefined) merged.layoutStyle = 'random';
  if (incoming.rotateBasis === undefined) merged.rotateBasis = 'random';
  if (incoming.palette === undefined) merged.palette = defaults.palette;
  if (!Array.isArray(incoming.rotations) || incoming.rotations.length === 0) {
    merged.rotations = defaults.rotations;
  }
  return merged;
}

function activeRowParams(value: unknown): LegacyRecord | undefined {
  if (!Array.isArray(value)) return undefined;
  const rows = value.filter(isRecord);
  if (rows.length === 0) return undefined;
  const active = rows.find((row) => row.visible !== false) ?? rows[0];
  return isRecord(active?.params) ? active.params : undefined;
}

function pickGroup(params: LegacyRecord, group: Group): LegacyRecord {
  const picked: LegacyRecord = {};
  for (const key of GROUP_KEYS[group]) {
    if (params[key] !== undefined) picked[key] = params[key];
  }
  return picked;
}

function effectiveParams(
  type: LegacyType,
  merged: LegacyRecord,
  sharedRows: LegacyRecord | undefined,
  layer: LegacyRecord | undefined
): LegacyRecord {
  const effective: LegacyRecord = { ...merged };
  const overrides = isRecord(layer?.overrides) ? layer.overrides : {};
  const layerParams = isRecord(layer?.params) ? layer.params : {};
  const layerRows = isRecord(layer?.designRows) ? layer.designRows : undefined;

  for (const group of GROUPS) {
    if (overrides[group] === true) {
      Object.assign(effective, pickGroup(mergeLegacyParams(type, layerParams), group));
      const row = activeRowParams(layerRows?.[group]);
      if (row) Object.assign(effective, pickGroup(row, group));
      continue;
    }
    const row = activeRowParams(sharedRows?.[group]);
    if (row) Object.assign(effective, pickGroup(row, group));
  }

  // Canvas, background, and lighting always come from the sketch, never a layer.
  for (const key of SKETCH_LEVEL_KEYS) {
    if (merged[key] !== undefined) effective[key] = merged[key];
  }

  return effective;
}

function warnDroppedDocumentParams(rawParams: LegacyRecord, ctx: WarningSink): void {
  const placement = rawParams.placementMode;
  for (const key of Object.keys(rawParams)) {
    const path = `params.${key}`;
    if ((THREE_D_PARAMS as readonly string[]).includes(key)) {
      ctx(
        'dropped-3d-param',
        path,
        `"${key}" only affects the legacy 3D preview and has no recipe equivalent`
      );
      continue;
    }
    if (key === 'spread') {
      ctx('dropped-param', path, '"spread" shapes the legacy scatter and has no recipe equivalent');
      continue;
    }
    if (key === 'placementMode') {
      if (placement !== 'scatter') {
        ctx(
          'dropped-param',
          path,
          `placement mode ${JSON.stringify(placement)} is a legacy composition preset; the recipe scatters inside the layout`
        );
      }
      continue;
    }
    if (key === 'bandCount') {
      if (placement === 'bands') {
        ctx(
          'dropped-param',
          path,
          '"bandCount" belongs to the legacy bands placement and has no recipe equivalent'
        );
      }
      continue;
    }
    if (!KNOWN_PARAMS.has(key)) {
      ctx('unmapped-param', path, `"${key}" has no recipe equivalent and was dropped`);
    }
  }
}

function mapPalette(value: unknown, ctx: WarningSink, path: string): string[] {
  const entries = Array.isArray(value) ? value : [];
  const colors: string[] = [];

  for (const [index, entry] of entries.entries()) {
    let color: unknown;
    let visible = true;
    if (typeof entry === 'string') {
      color = entry;
    } else if (isRecord(entry)) {
      color = entry.color;
      visible = entry.visible !== false;
    } else {
      warnInvalid(ctx, `${path}.palette[${index}]`, 'a #rrggbb string or { color, visible }');
      continue;
    }

    if (!visible) continue;
    if (typeof color !== 'string' || !HEX_COLOR.test(color)) {
      warnInvalid(ctx, `${path}.palette[${index}]`, 'a #rrggbb color');
      continue;
    }
    colors.push(color);
  }

  if (colors.length === 0) {
    ctx('empty-palette', `${path}.palette`, 'no visible valid colors; falling back to #ffffff');
    return ['#ffffff'];
  }

  return colors;
}

function mapSize(
  params: LegacyRecord,
  ctx: WarningSink,
  path: string
): RecipeV1Input['layers'][number]['designs']['size'] {
  const min = Math.max(0.0001, numeric(ctx, params.sizeMin, 2, `${path}.sizeMin`));
  const rawMax = Math.max(0.0001, numeric(ctx, params.sizeMax, 5, `${path}.sizeMax`));
  const max = rawMax >= min ? rawMax : min;
  if (rawMax < min) {
    ctx('invalid-value', `${path}.sizeMax`, 'max must be >= min; clamped sizeMax up to sizeMin');
  }

  const format = enumOr(
    ctx,
    params.sizeFormat,
    ['percent', 'pixel'] as const,
    'percent',
    `${path}.sizeFormat`
  );

  let basis: 'canvas-width' | 'canvas-height' = 'canvas-height';
  const rawBasis = params.sizeBasis;
  if (rawBasis === 'canvasWidth' || rawBasis === 'canvas-width') {
    basis = 'canvas-width';
  } else if (rawBasis === 'canvasHeight' || rawBasis === 'canvas-height') {
    basis = 'canvas-height';
  } else if (rawBasis === 'width') {
    basis = 'canvas-width';
    ctx(
      'unmapped-basis',
      `${path}.sizeBasis`,
      'layer-width basis has no recipe equivalent; using canvas-width'
    );
  } else if (rawBasis === 'height') {
    basis = 'canvas-height';
    ctx(
      'unmapped-basis',
      `${path}.sizeBasis`,
      'layer-height basis has no recipe equivalent; using canvas-height'
    );
  } else if (rawBasis !== undefined) {
    ctx(
      'unmapped-basis',
      `${path}.sizeBasis`,
      `unknown basis ${JSON.stringify(rawBasis)}; using canvas-height`
    );
  }

  return { min, max, format, basis };
}

type FillDesign = RecipeV1Input['layers'][number]['designs']['fill'];
type StrokeDesign = RecipeV1Input['layers'][number]['designs']['stroke'];

function mapColorBasis(
  side: 'fill',
  params: LegacyRecord,
  ctx: WarningSink,
  path: string,
  fallbackColor: string
): FillDesign;
function mapColorBasis(
  side: 'stroke',
  params: LegacyRecord,
  ctx: WarningSink,
  path: string,
  fallbackColor: string
): StrokeDesign;
function mapColorBasis(
  side: 'fill' | 'stroke',
  params: LegacyRecord,
  ctx: WarningSink,
  path: string,
  fallbackColor: string
): FillDesign | StrokeDesign {
  const key = side === 'fill' ? 'fillBasis' : 'strokeBasis';
  const raw = params[key];
  const mapped: Record<string, string> = {
    defined: 'defined',
    random: 'random',
    paletteSelected: 'palette-selected',
    paletteRandom: 'palette-random',
    paletteLoop: 'palette-loop',
    paletteLoopReverse: 'palette-loop-reverse',
    pixel: 'pixel'
  };

  let basis = typeof raw === 'string' ? mapped[raw] : undefined;
  if (basis === undefined) {
    ctx(
      'unsupported-basis',
      `${path}.${key}`,
      `unknown ${side} basis ${JSON.stringify(raw)}; using ${side === 'fill' ? 'palette-loop' : 'none'}`
    );
    return side === 'fill' ? { basis: 'palette-loop' } : { basis: 'none' };
  }

  if (basis === 'pixel') {
    ctx(
      'pixel-basis-not-embedded',
      `${path}.${key}`,
      `legacy pixel ${side} needs an embedded image, which import does not do; using ${
        side === 'fill' ? 'palette-loop' : 'defined'
      }`
    );
    basis = side === 'fill' ? 'palette-loop' : 'defined';
  }

  if (basis === 'defined') {
    const color = hexOr(
      ctx,
      params[side === 'fill' ? 'fillColor' : 'strokeColor'],
      fallbackColor,
      `${path}.${side}Color`
    );
    return { basis: 'defined', color };
  }
  if (basis === 'random') return { basis: 'random' };
  if (basis === 'palette-selected') return { basis: 'palette-selected' };
  if (basis === 'palette-random') return { basis: 'palette-random' };
  if (basis === 'palette-loop') return { basis: 'palette-loop' };
  if (basis === 'palette-loop-reverse') return { basis: 'palette-loop-reverse' };
  return side === 'fill' ? { basis: 'palette-loop' } : { basis: 'none' };
}

function mapLine(
  params: LegacyRecord,
  ctx: WarningSink,
  path: string
): RecipeV1Input['layers'][number]['designs']['line'] {
  const rawWidth = numeric(ctx, params.lineWidth, 0, `${path}.lineWidth`);
  const width = Math.max(0, rawWidth);
  if (rawWidth < 0) ctx('invalid-value', `${path}.lineWidth`, 'line width cannot be negative; using 0');
  const format = enumOr(
    ctx,
    params.lineFormat,
    ['percent', 'pixel'] as const,
    'percent',
    `${path}.lineFormat`
  );

  let basis: 'size' | 'canvas-width' | 'canvas-height' = 'size';
  const rawBasis = params.lineBasis;
  if (rawBasis === 'canvasWidth' || rawBasis === 'canvas-width') {
    basis = 'canvas-width';
  } else if (rawBasis === 'canvasHeight' || rawBasis === 'canvas-height') {
    basis = 'canvas-height';
  } else if (rawBasis === 'width') {
    basis = 'canvas-width';
    ctx(
      'unmapped-basis',
      `${path}.lineBasis`,
      'layer-width basis has no recipe equivalent; using canvas-width'
    );
  } else if (rawBasis === 'height') {
    basis = 'canvas-height';
    ctx(
      'unmapped-basis',
      `${path}.lineBasis`,
      'layer-height basis has no recipe equivalent; using canvas-height'
    );
  } else if (rawBasis !== undefined && rawBasis !== 'size') {
    ctx('unmapped-basis', `${path}.lineBasis`, `unknown basis ${JSON.stringify(rawBasis)}; using size`);
  }

  return { width, format, basis };
}

function rotationValues(value: unknown, ctx: WarningSink, path: string): RotationValue[] {
  if (!Array.isArray(value)) {
    ctx('invalid-value', path, 'expected a non-empty rotation list; using 0');
    return [0];
  }
  const values = value.filter(
    (entry): entry is RotationValue =>
      isFiniteNumber(entry) || (typeof entry === 'string' && COMPASS_SET.has(entry))
  );
  if (values.length === 0) {
    ctx('invalid-value', path, 'no valid rotations; using 0');
    return [0];
  }
  if (values.length !== value.length) {
    ctx('invalid-value', path, `${value.length - values.length} invalid rotation(s) were dropped`);
  }
  return values;
}

function mapRotate(
  params: LegacyRecord,
  ctx: WarningSink,
  path: string
): RecipeV1Input['layers'][number]['designs']['rotate'] {
  const raw = params.rotateBasis;
  if (raw === 'defined') {
    return { basis: 'defined', value: numeric(ctx, params.rotationValue, 0, `${path}.rotationValue`) };
  }
  if (typeof raw === 'string' && COMPASS_SET.has(raw)) {
    return { basis: 'defined', value: raw as Compass };
  }
  if (raw === 'random') {
    const max = Math.max(0, numeric(ctx, params.rotationRange, 360, `${path}.rotationRange`));
    return { basis: 'random', min: 0, max };
  }
  if (raw === 'visibleRandom' || raw === 'visibleLoop' || raw === 'visibleLoopReverse') {
    const basis =
      raw === 'visibleRandom'
        ? 'values-random'
        : raw === 'visibleLoop'
          ? 'values-loop'
          : 'values-loop-reverse';
    return { basis, values: rotationValues(params.rotations, ctx, `${path}.rotations`) };
  }
  ctx(
    'unsupported-basis',
    `${path}.rotateBasis`,
    `unknown rotate basis ${JSON.stringify(raw)}; using random`
  );
  return { basis: 'random', min: 0, max: 360 };
}

interface LayoutResult {
  layout: RecipeV1Input['layers'][number]['designs']['layout'];
  count: number;
}

function mapLayout(params: LegacyRecord, ctx: WarningSink, path: string, remaining: number): LayoutResult {
  const style = params.layoutStyle;
  const requestedCount = Math.max(
    1,
    Math.round(numeric(ctx, params.triangleCount, 72, `${path}.triangleCount`))
  );

  if (style === 'grid') {
    const requestedRows = integer(ctx, params.layoutRows, 8, 2, 1000, `${path}.layoutRows`);
    const requestedColumns = integer(ctx, params.layoutColumns, 9, 2, 1000, `${path}.layoutColumns`);

    if (
      isFiniteNumber(params.triangleCount) &&
      Math.round(params.triangleCount) !== requestedRows * requestedColumns
    ) {
      ctx(
        'unmapped-param',
        `${path}.triangleCount`,
        `grid layout takes its count from layoutRows × layoutColumns (${requestedRows * requestedColumns}); triangleCount is ignored`
      );
    }

    let rows = requestedRows;
    let columns = requestedColumns;
    let count = rows * columns;

    if (count > remaining) {
      columns = Math.max(2, Math.min(columns, Math.floor(remaining / rows)));
      count = rows * columns;
      if (count > remaining) {
        rows = Math.max(2, Math.min(rows, Math.floor(remaining / columns)));
        count = rows * columns;
      }
      if (count > remaining) {
        // Not even a 2 × 2 grid fits the remaining budget.
        const fallback = Math.max(1, remaining);
        ctx(
          'clamped-triangle-count',
          `${path}.layoutRows`,
          `item budget leaves room for ${fallback}; grid cannot fit, using a random layout with ${fallback}`
        );
        return { layout: { style: 'random', count: fallback }, count: fallback };
      }
      ctx(
        'clamped-triangle-count',
        `${path}.layoutColumns`,
        `item budget clamped the grid to ${rows} × ${columns} (${count} items)`
      );
    }

    return { layout: { style: 'grid', rows, columns }, count };
  }

  if (style !== undefined && style !== 'random') {
    ctx(
      'unsupported-layout-style',
      `${path}.layoutStyle`,
      `unsupported layoutStyle ${JSON.stringify(style)}; using random`
    );
  }

  const count = Math.min(requestedCount, remaining);
  if (count < requestedCount) {
    ctx(
      'clamped-triangle-count',
      `${path}.triangleCount`,
      `item budget clamped triangleCount from ${requestedCount} to ${count}`
    );
  }
  return { layout: { style: 'random', count }, count };
}

function mapLayerFrame(layer: LegacyRecord | undefined, ctx: WarningSink, path: string) {
  if (!layer) return undefined;
  const keys = ['frameX', 'frameY', 'frameWidth', 'frameHeight'] as const;
  if (!keys.some((key) => layer[key] !== undefined)) return undefined;

  const x = numeric(ctx, layer.frameX, 0, `${path}.frameX`);
  const y = numeric(ctx, layer.frameY, 0, `${path}.frameY`);
  const width = numeric(ctx, layer.frameWidth, 100, `${path}.frameWidth`);
  const height = numeric(ctx, layer.frameHeight, 100, `${path}.frameHeight`);
  if (width <= 0 || height <= 0) {
    ctx('invalid-value', `${path}.frameWidth`, 'frame width and height must be positive; using 100 × 100');
    return {
      x,
      y,
      width: width > 0 ? width : 100,
      height: height > 0 ? height : 100,
      format: 'percent' as const
    };
  }
  return { x, y, width, height, format: 'percent' as const };
}

export function sketchDocumentToRecipe(doc: unknown): SketchImportResult {
  const warnings: SketchImportWarning[] = [];
  const ctx: WarningSink = (code, path, message) => {
    warnings.push({ code, path, message });
  };
  const fail = (reason: string): SketchImportResult => ({ ok: false, reason, warnings });

  if (!isRecord(doc)) {
    return fail('expected a sketch document object');
  }

  const type = doc.type;
  if (typeof type !== 'string' || type.length === 0) {
    return fail('sketch is missing a "type"');
  }
  if (!LEGACY_TYPE_SET.has(type)) {
    return fail(
      `unsupported sketch type ${JSON.stringify(type)}; expected one of ${LEGACY_TYPES.join(', ')}`
    );
  }
  const legacyType = type as LegacyType;
  if (legacyType !== 'triangleField') {
    ctx(
      'mapped-sketch-type',
      'type',
      `legacy type ${JSON.stringify(legacyType)} maps to the single recipe triangle template`
    );
  }

  if (!isRecord(doc.params)) {
    return fail('sketch is missing a "params" object');
  }
  const rawParams = doc.params;
  const mergedParams = mergeLegacyParams(legacyType, rawParams);
  warnDroppedDocumentParams(rawParams, ctx);

  const editorMode = doc.editorMode;
  if (editorMode !== undefined && editorMode !== 'form') {
    ctx(
      'dropped-script',
      'editorMode',
      `editorMode ${JSON.stringify(editorMode)} runs custom code; only the form params were imported`
    );
  } else if (editorMode === undefined && typeof doc.script === 'string' && doc.script.trim().length > 0) {
    ctx('dropped-script', 'script', 'script field ignored; only the form params were imported');
  }

  const rawLayers = doc.layers;
  if (rawLayers !== undefined && !Array.isArray(rawLayers)) {
    return fail('"layers" must be an array when present');
  }
  const suppliedLayers = Array.isArray(rawLayers) ? rawLayers.filter(isRecord) : [];
  const visibleLayers = suppliedLayers.filter((layer) => layer.visible !== false);

  let sourceLayers: Array<LegacyRecord | undefined>;
  if (visibleLayers.length === 0) {
    if (suppliedLayers.length > 0) {
      ctx(
        'no-visible-layers',
        'layers',
        'every layer is hidden; importing one visible layer from the shared params'
      );
    }
    sourceLayers = [undefined];
  } else {
    sourceLayers = visibleLayers;
  }

  if (sourceLayers.length > 8) {
    for (let index = 8; index < sourceLayers.length; index += 1) {
      ctx(
        'dropped-layer',
        `layers[${index}]`,
        'schemaVersion 1 allows at most 8 layers; this layer was dropped'
      );
    }
    sourceLayers = sourceLayers.slice(0, 8);
  }

  const sharedRows = isRecord(doc.designRows) ? doc.designRows : undefined;

  const width = Math.min(
    20_000,
    Math.max(1, integer(ctx, mergedParams.canvasWidth, 1080, 1, 20_000, 'params.canvasWidth'))
  );
  const height = Math.min(
    20_000,
    Math.max(1, integer(ctx, mergedParams.canvasHeight, 1920, 1, 20_000, 'params.canvasHeight'))
  );
  const background = hexOr(
    ctx,
    mergedParams.backgroundTop,
    hexOr(ctx, mergedParams.backgroundBottom, '#000000', 'params.backgroundBottom'),
    'params.backgroundTop'
  );
  const gradientTop = mergedParams.backgroundTop;
  const gradientBottom = mergedParams.backgroundBottom;
  if (
    typeof gradientTop === 'string' &&
    typeof gradientBottom === 'string' &&
    gradientTop.toLowerCase() !== gradientBottom.toLowerCase()
  ) {
    ctx(
      'gradient-background-flattened',
      'params.backgroundBottom',
      `legacy gradient ${gradientTop} → ${gradientBottom} is flattened to ${background}`
    );
  }

  const layers: RecipeV1Input['layers'] = [];
  let remaining = ITEM_BUDGET;

  for (const [index, rawLayer] of sourceLayers.entries()) {
    const path = `layers[${index}]`;

    if (
      rawLayer &&
      (isRecord(rawLayer.sourceImage) ||
        (Array.isArray(rawLayer.sourceImages) && rawLayer.sourceImages.length > 0))
    ) {
      ctx(
        'image-layer-not-embedded',
        `${path}.sourceImage`,
        'image data is not embedded during import; the layer imports as plain triangle art'
      );
    }
    if (rawLayer && rawLayer.tone !== undefined) {
      ctx('dropped-image-tone', `${path}.tone`, 'image tone needs an embedded image and was dropped');
    }

    if (remaining <= 0) {
      ctx('dropped-layer', path, 'item budget is exhausted; this layer was dropped');
      continue;
    }

    const params = effectiveParams(legacyType, mergedParams, sharedRows, rawLayer);
    const { layout, count } = mapLayout(params, ctx, path, remaining);
    remaining -= count;

    const designs: RecipeV1Input['layers'][number]['designs'] = {
      template: { shape: 'triangle' },
      layout,
      size: mapSize(params, ctx, path),
      palette: mapPalette(params.palette, ctx, path),
      fill: mapColorBasis('fill', params, ctx, path, '#ffffff'),
      stroke: mapColorBasis('stroke', params, ctx, path, '#000000'),
      line: mapLine(params, ctx, path),
      rotate: mapRotate(params, ctx, path)
    };

    const layer: RecipeV1Input['layers'][number] = { designs };
    if (typeof rawLayer?.name === 'string' && rawLayer.name.length > 0) layer.name = rawLayer.name;
    const frame = mapLayerFrame(rawLayer, ctx, path);
    if (frame) layer.frame = frame;
    layers.push(layer);
  }

  if (layers.length === 0) {
    return fail('sketch produced no layers');
  }

  const recipe: RecipeV1Input = {
    schemaVersion: 1,
    canvas: { width, height, background },
    layers
  };

  const name = doc.name;
  if (typeof name === 'string' && name.length > 0) recipe.name = name;
  const description = doc.description;
  if (typeof description === 'string' && description.length > 0) recipe.description = description;

  try {
    validateRecipe(recipe);
  } catch (error) {
    return fail(`imported recipe failed validation: ${(error as Error).message}`);
  }

  return { ok: true, recipe, warnings };
}
