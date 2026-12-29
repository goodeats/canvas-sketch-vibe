import { z } from 'zod';
import { imageDesign } from './schema-image.js';
import { cellSkip, flowLayout, type layoutDesign, type sizeDesign } from './schema-layout.js';
import { paletteColors } from './schema-palette.js';
import { placementDesign } from './schema-placement.js';
import { rotation } from './schema-primitives.js';
import type { lineDesign, rotateDesign } from './schema-style.js';
import { toneDesign } from './schema-tone.js';

/**
 * Max entries in a stackable design list (engine 2.12.0). Matches paint-list
 * caps from 2.11.0 so Lab and recipe JSON stay consistent across design types.
 */
export const DESIGN_LIST_LIMIT = 8;

const designListId = z
  .string()
  .min(1)
  .max(64)
  .regex(/^[A-Za-z0-9_-]+$/)
  .describe(
    'Optional stable id for a stacked design entry (engine 2.12.0). Set id on every entry in the list, or on none. Ids are for UI identity and import/duplicate; single-valued lists still draw from the singular stream (seed:layerN:position, size, rotate, …), not per-entry streams.'
  );

const designListLabel = z
  .string()
  .min(1)
  .max(64)
  .describe('Optional human label for a stacked design entry (engine 2.12.0).');

const designListHidden = z
  .boolean()
  .describe(
    'When true, this entry is kept in the recipe but ignored for generation (engine 2.12.0). Hidden entries do not change RNG streams or rendered output.'
  );

/** Shared optional meta on every stacked design-list entry (and on paint lists). */
export const designListMeta = {
  id: designListId.optional(),
  label: designListLabel.optional(),
  hidden: designListHidden.optional()
} as const;

const layoutJitter = z
  .number()
  .finite()
  .min(0)
  .max(1)
  .describe(
    'Optional seeded position jitter for a structured layout (engine 2.6.0). 0 (or omitted) is exactly the stable cell centre; 1 blends fully toward a random position inside the layer frame. Values between blend linearly. The cell index stays the same for triangle N. Jitter draws from seed:layerN:position only when it is greater than 0. Older pins reject jitter.'
  );

const tessellateAngle = rotation.describe(
  'Optional lattice angle for tessellate (engine 2.9.0). Degrees clockwise from up, or a compass direction (N=0, NE=45, …). The mesh and every tile rotate together about the layer frame centre; omitted or 0 matches the axis-aligned lattice. Older pins reject angle.'
);

/**
 * One entry in `designs.layouts` (engine 2.12.0). Same shapes as `layout`, plus
 * optional id, label, and hidden. Index 0 is the bottom of the stack; the
 * topmost visible entry wins.
 */
export const layoutStackEntry = z.discriminatedUnion('style', [
  flowLayout.extend(designListMeta),
  z.strictObject({
    style: z.literal('random'),
    count: z.int().min(1).max(200_000),
    ...designListMeta
  }),
  z.strictObject({
    style: z.literal('grid'),
    ...cellSkip,
    rows: z.int().min(2).max(1000),
    columns: z.int().min(2).max(1000),
    jitter: layoutJitter.optional(),
    ...designListMeta
  }),
  z.strictObject({
    style: z.literal('tessellate'),
    ...cellSkip,
    columns: z.int().min(2).max(1000),
    jitter: layoutJitter.optional(),
    angle: tessellateAngle.optional(),
    ...designListMeta
  }),
  z.strictObject({
    style: z.literal('sierpinski'),
    ...cellSkip,
    depth: z.int().min(0).default(4),
    ...designListMeta
  })
]);

/** One entry in `designs.sizes` (engine 2.12.0). */
export const sizeStackEntry = z
  .strictObject({
    min: z.number().positive(),
    max: z.number().positive(),
    format: z.enum(['percent', 'pixel']).default('percent'),
    basis: z.enum(['canvas-width', 'canvas-height']).default('canvas-width'),
    ...designListMeta
  })
  .refine((size) => size.max >= size.min, { message: 'max must be >= min', path: ['max'] });

/** One entry in `designs.palettes` (engine 2.12.0). `colors` replaces singular `palette`. */
export const paletteStackEntry = z.strictObject({
  colors: paletteColors.describe(
    'Palette colors: `#rrggbb` or `{ color, weight }` (engine 2.13.0). Weights apply to palette-random only.'
  ),
  ...designListMeta
});

const rotationValues = z.array(rotation).min(1);

/** One entry in `designs.rotates` (engine 2.12.0). */
export const rotateStackEntry = z.discriminatedUnion('basis', [
  z.strictObject({ basis: z.literal('defined'), value: rotation, ...designListMeta }),
  z.strictObject({
    basis: z.literal('random'),
    min: z.number().default(0),
    max: z.number().default(360),
    ...designListMeta
  }),
  z.strictObject({ basis: z.literal('values-random'), values: rotationValues, ...designListMeta }),
  z.strictObject({ basis: z.literal('values-loop'), values: rotationValues, ...designListMeta }),
  z.strictObject({
    basis: z.literal('values-loop-reverse'),
    values: rotationValues,
    ...designListMeta
  })
]);

const lineWidthRange = z
  .strictObject({
    min: z.number().finite().min(0),
    max: z.number().finite().min(0)
  })
  .refine((width) => width.max >= width.min, { message: 'max must be >= min', path: ['max'] });

/** One entry in `designs.lines` (engine 2.12.0). */
export const lineStackEntry = z.strictObject({
  width: z.union([z.number().finite().min(0), lineWidthRange]),
  format: z.enum(['percent', 'pixel']).default('pixel'),
  basis: z.enum(['size', 'canvas-width', 'canvas-height']).default('size'),
  ...designListMeta
});

/** One entry in `designs.tones` (engine 2.12.0). */
export const toneStackEntry = toneDesign.and(z.strictObject(designListMeta));

/** One entry in `designs.placements` (engine 2.12.0). */
export const placementStackEntry = placementDesign.and(z.strictObject(designListMeta));

/** One entry in `designs.images` (engine 2.12.0). */
export const imageStackEntry = imageDesign.and(z.strictObject(designListMeta));

export type DesignListMeta = {
  id?: string;
  label?: string;
  hidden?: boolean;
};

/** Last visible entry wins (index 0 = bottom, matching fills/strokes). */
export function topmostVisibleEntry<T extends DesignListMeta>(list: readonly T[] | undefined): T | undefined {
  if (list === undefined) return undefined;
  for (let index = list.length - 1; index >= 0; index -= 1) {
    const entry = list[index];
    if (entry !== undefined && entry.hidden !== true) return entry;
  }
  return undefined;
}

export function stripDesignListMeta<T extends DesignListMeta>(entry: T): Omit<T, 'id' | 'label' | 'hidden'> {
  const { id: _id, label: _label, hidden: _hidden, ...rest } = entry;
  return rest;
}

/** Design-list field names that use topmost-visible resolution (not paint stacks). */
export const SINGLE_VALUED_DESIGN_LIST_KEYS = [
  'layouts',
  'sizes',
  'palettes',
  'rotates',
  'lines',
  'tones',
  'placements',
  'images'
] as const;

export type SingleValuedDesignListKey = (typeof SINGLE_VALUED_DESIGN_LIST_KEYS)[number];

/** True when any single-valued stackable design list is present on the layer. */
export function layerUsesDesignLists(designs: {
  layouts?: unknown;
  sizes?: unknown;
  palettes?: unknown;
  rotates?: unknown;
  lines?: unknown;
  tones?: unknown;
  placements?: unknown;
  images?: unknown;
}): boolean {
  return SINGLE_VALUED_DESIGN_LIST_KEYS.some((key) => designs[key] !== undefined);
}

type StackableDesigns = {
  layout: unknown;
  layouts?: ReadonlyArray<DesignListMeta & Record<string, unknown>>;
  size: unknown;
  sizes?: ReadonlyArray<DesignListMeta & Record<string, unknown>>;
  palette: unknown;
  palettes?: ReadonlyArray<DesignListMeta & { colors: unknown }>;
  rotate: unknown;
  rotates?: ReadonlyArray<DesignListMeta & Record<string, unknown>>;
  line: unknown;
  lines?: ReadonlyArray<DesignListMeta & Record<string, unknown>>;
  tone?: unknown;
  tones?: ReadonlyArray<DesignListMeta & Record<string, unknown>>;
  placement?: unknown;
  placements?: ReadonlyArray<DesignListMeta & Record<string, unknown>>;
  image?: unknown;
  images?: ReadonlyArray<DesignListMeta & Record<string, unknown>>;
  fills?: unknown;
  strokes?: unknown;
  [key: string]: unknown;
};

/**
 * Resolve single-valued design lists to singular fields. Index 0 is the bottom
 * of the stack (same as fills/strokes); the topmost visible entry wins. All-hidden
 * lists fall back to the singular field. Paint lists (`fills` / `strokes`) are
 * left unchanged for the engine's bottom-to-top stack path. List fields are
 * stripped from the result so callers see only effective singulars.
 */
export function resolveStackedDesigns<T extends StackableDesigns>(designs: T): T {
  const next: StackableDesigns = { ...designs };

  const layoutEntry = topmostVisibleEntry(designs.layouts);
  if (layoutEntry !== undefined) {
    next.layout = stripDesignListMeta(layoutEntry);
  }
  delete next.layouts;

  const sizeEntry = topmostVisibleEntry(designs.sizes);
  if (sizeEntry !== undefined) {
    next.size = stripDesignListMeta(sizeEntry);
  }
  delete next.sizes;

  const paletteEntry = topmostVisibleEntry(designs.palettes);
  if (paletteEntry !== undefined) {
    next.palette = paletteEntry.colors;
  }
  delete next.palettes;

  const rotateEntry = topmostVisibleEntry(designs.rotates);
  if (rotateEntry !== undefined) {
    next.rotate = stripDesignListMeta(rotateEntry);
  }
  delete next.rotates;

  const lineEntry = topmostVisibleEntry(designs.lines);
  if (lineEntry !== undefined) {
    next.line = stripDesignListMeta(lineEntry);
  }
  delete next.lines;

  const toneEntry = topmostVisibleEntry(designs.tones);
  if (toneEntry !== undefined) {
    next.tone = stripDesignListMeta(toneEntry);
  }
  delete next.tones;

  const placementEntry = topmostVisibleEntry(designs.placements);
  if (placementEntry !== undefined) {
    next.placement = stripDesignListMeta(placementEntry);
  }
  delete next.placements;

  const imageEntry = topmostVisibleEntry(designs.images);
  if (imageEntry !== undefined) {
    next.image = stripDesignListMeta(imageEntry);
  }
  delete next.images;

  return next as T;
}

/** Keep schema modules honest: stack entry shapes must stay assignable to singulars. */
export type _LayoutStackCheck = z.infer<typeof layoutStackEntry> extends DesignListMeta ? true : never;
export type _SizeStackCheck = z.infer<typeof sizeStackEntry> extends DesignListMeta ? true : never;
export type _LayoutSingularCheck = z.infer<typeof layoutDesign>;
export type _SizeSingularCheck = z.infer<typeof sizeDesign>;
export type _RotateSingularCheck = z.infer<typeof rotateDesign>;
export type _LineSingularCheck = z.infer<typeof lineDesign>;
