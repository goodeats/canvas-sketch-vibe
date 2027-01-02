import { z } from 'zod';
import { templateDocumentSchema } from '../templates/index.js';
import {
  fillBases,
  imageFits,
  layoutStyles,
  lineBases,
  lineFormats,
  placementModes,
  rotateBases,
  sizeBases,
  sizeFormats,
  sketchTypes,
  strokeBases
} from './constants.js';
import { buildDefaultScript } from './defaults.js';
import { mergeExportSettings } from './export.js';
import {
  LAYER_FRAME_AXIS_MAX,
  LAYER_FRAME_AXIS_MIN,
  LAYER_FRAME_SIZE_MAX,
  LAYER_FRAME_SIZE_MIN
} from './frame.js';
import { normalizeSketchLayers } from './layers.js';
import { normalizePalette } from './palette.js';
import { resolveTemplateExampleId } from './template-selection.js';
import type { SketchTone } from './tone.js';
import type {
  CompassDirection,
  CreateSketchInput,
  DuplicateSketchInput,
  ImageFit,
  LayerOverrides,
  LayerSourceImage,
  RenameSketchInput,
  ScriptTriangleSpec,
  SketchDocument,
  SketchDraft,
  SketchEditorMode,
  SketchExportSettings,
  SketchLayer,
  SketchParams,
  SketchScriptResult,
  SketchSourceImage,
  SketchSourceImageMetadata,
  SketchType,
  UpdateSketchInput
} from './types.js';
import { mergeSketchParams, normalizeSketchId } from './utils.js';

const placementModeValues = Object.keys(placementModes) as [
  SketchParams['placementMode'],
  ...SketchParams['placementMode'][]
];
const layoutStyleValues = Object.keys(layoutStyles) as [
  SketchParams['layoutStyle'],
  ...SketchParams['layoutStyle'][]
];
const fillBasisValues = Object.keys(fillBases) as [SketchParams['fillBasis'], ...SketchParams['fillBasis'][]];
const strokeBasisValues = Object.keys(strokeBases) as [
  SketchParams['strokeBasis'],
  ...SketchParams['strokeBasis'][]
];
const sizeFormatValues = Object.keys(sizeFormats) as [
  SketchParams['sizeFormat'],
  ...SketchParams['sizeFormat'][]
];
const lineFormatValues = Object.keys(lineFormats) as [
  SketchParams['lineFormat'],
  ...SketchParams['lineFormat'][]
];
const sizeBasisValues = Object.keys(sizeBases) as [SketchParams['sizeBasis'], ...SketchParams['sizeBasis'][]];
const lineBasisValues = Object.keys(lineBases) as [SketchParams['lineBasis'], ...SketchParams['lineBasis'][]];
const rotateBasisValues = Object.keys(rotateBases) as [
  SketchParams['rotateBasis'],
  ...SketchParams['rotateBasis'][]
];
const compassDirectionValues = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as [
  CompassDirection,
  ...CompassDirection[]
];
const sketchTypeValues = Object.keys(sketchTypes) as [SketchType, ...SketchType[]];
const sketchEditorModeValues = ['form', 'script', 'json'] as [SketchEditorMode, ...SketchEditorMode[]];
const imageFitValues = Object.keys(imageFits) as [ImageFit, ...ImageFit[]];

const colorSchema = z
  .string()
  .regex(/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/, 'Use a valid hex color.');

const paletteColorSchema = z.object({
  id: z.string().min(1),
  color: colorSchema,
  visible: z.boolean()
});
const finiteNumberSchema = z.coerce.number().finite();
const positiveNumberSchema = finiteNumberSchema.positive();
const nonNegativeNumberSchema = finiteNumberSchema.min(0);
const opacityNumberSchema = finiteNumberSchema.min(0).max(1);

export const placementModeSchema = z.enum(placementModeValues);
export const layoutStyleSchema = z.enum(layoutStyleValues);
export const fillBasisSchema = z.enum(fillBasisValues);
export const strokeBasisSchema = z.enum(strokeBasisValues);
export const sizeFormatSchema = z.enum(sizeFormatValues);
export const lineFormatSchema = z.enum(lineFormatValues);
export const sizeBasisSchema = z.enum(sizeBasisValues);
export const lineBasisSchema = z.enum(lineBasisValues);
export const rotateBasisSchema = z.enum(rotateBasisValues);
export const compassDirectionSchema = z.enum(compassDirectionValues);
export const rotationEntrySchema = z.union([finiteNumberSchema, compassDirectionSchema]);
export const sketchTypeSchema = z.enum(sketchTypeValues);
export const sketchEditorModeSchema = z.enum(sketchEditorModeValues);
export const imageFitSchema = z.enum(imageFitValues);

const sourceImageMetadataSchema = {
  originalFileName: z.string().trim().min(1).max(160).optional(),
  originalBytes: positiveNumberSchema.optional(),
  sizeBytes: positiveNumberSchema.optional(),
  compressed: z.boolean().optional(),
  uploadedAt: z.string().datetime().optional()
} satisfies Record<keyof SketchSourceImageMetadata, z.ZodTypeAny>;

export const sketchSourceImageSchema = z.object({
  path: z.string().trim().min(1),
  width: positiveNumberSchema,
  height: positiveNumberSchema,
  mimeType: z.string().trim().min(1).optional(),
  ...sourceImageMetadataSchema
}) satisfies z.ZodType<SketchSourceImage>;

export const layerSourceImageSchema = z.object({
  id: z.string().trim().min(1),
  path: z.string().trim().min(1),
  width: positiveNumberSchema,
  height: positiveNumberSchema,
  mimeType: z.string().trim().min(1).optional(),
  visible: z.boolean(),
  opacity: opacityNumberSchema.optional(),
  ...sourceImageMetadataSchema
}) satisfies z.ZodType<LayerSourceImage>;

const toneChannelValues = ['luminance', 'hsl-h', 'hsl-s', 'hsl-l', 'oklch-l', 'oklch-c', 'oklch-h'] as const;

const toneMatchSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('channel'),
    channel: z.enum(toneChannelValues),
    min: finiteNumberSchema,
    max: finiteNumberSchema
  }),
  z.object({
    type: z.literal('color'),
    color: colorSchema,
    tolerance: finiteNumberSchema.min(0).max(1)
  })
]);

const toneAlphaSchema = z
  .object({
    min: z.coerce.number().int().min(0).max(255),
    max: z.coerce.number().int().min(0).max(255)
  })
  .refine((value) => value.max >= value.min, { path: ['max'], message: 'max must be >= min' });

const toneConditionSchema = z
  .object({
    match: toneMatchSchema.optional(),
    alpha: toneAlphaSchema.optional(),
    invert: z.boolean().optional()
  })
  .refine((value) => value.match !== undefined || value.alpha !== undefined, {
    message: 'condition requires match or alpha'
  });

export const sketchToneSchema = z.object({
  when: toneConditionSchema,
  targets: z
    .array(z.enum(['fill', 'stroke']))
    .min(1, 'Pick at least one target.')
    .refine((targets) => new Set(targets).size === targets.length, {
      message: 'targets must be unique'
    })
    .optional(),
  mode: z.enum(['shift', 'proportional']).optional(),
  amount: finiteNumberSchema
    .min(-1)
    .max(1)
    .refine((value) => value !== 0, 'amount must be non-zero')
}) satisfies z.ZodType<SketchTone>;

const layerFrameSchema = {
  frameX: finiteNumberSchema.min(LAYER_FRAME_AXIS_MIN).max(LAYER_FRAME_AXIS_MAX).optional(),
  frameY: finiteNumberSchema.min(LAYER_FRAME_AXIS_MIN).max(LAYER_FRAME_AXIS_MAX).optional(),
  frameWidth: finiteNumberSchema.min(LAYER_FRAME_SIZE_MIN).max(LAYER_FRAME_SIZE_MAX).optional(),
  frameHeight: finiteNumberSchema.min(LAYER_FRAME_SIZE_MIN).max(LAYER_FRAME_SIZE_MAX).optional(),
  sourceImage: sketchSourceImageSchema.optional(),
  sourceImages: z.array(layerSourceImageSchema).optional(),
  imageFit: imageFitSchema.optional(),
  imageHideInOutput: z.boolean().optional(),
  tone: sketchToneSchema.optional()
} as const;

const canvasDimensionSchema = z.coerce.number().int().min(100).max(10000);

const exportDimensionModeSchema = z.enum(['frame', 'preset', 'custom']);
const exportUnitSchema = z.enum(['px', 'in', 'mm']);
const exportOrientationSchema = z.enum(['portrait', 'landscape']);
const exportEncodingSchema = z.enum(['image/png', 'image/jpeg', 'image/webp']);

export const sketchExportSettingsSchema = z.object({
  dimensionMode: exportDimensionModeSchema,
  preset: z.string().trim().min(1),
  customWidth: positiveNumberSchema,
  customHeight: positiveNumberSchema,
  units: exportUnitSchema,
  pixelsPerInch: z.coerce.number().int().min(72).max(1200),
  bleed: nonNegativeNumberSchema,
  orientation: exportOrientationSchema,
  encoding: exportEncodingSchema,
  encodingQuality: z.coerce.number().min(0.1).max(1),
  filePrefix: z.string().trim().min(1).max(64)
}) satisfies z.ZodType<SketchExportSettings>;

export const sketchParamsSchema = z.object({
  canvasWidth: canvasDimensionSchema,
  canvasHeight: canvasDimensionSchema,
  triangleCount: z.coerce.number().int().min(1),
  layoutStyle: layoutStyleSchema,
  layoutRows: z.coerce.number().int().min(1).max(3000),
  layoutColumns: z.coerce.number().int().min(1).max(3000),
  sizeMin: positiveNumberSchema,
  sizeMax: positiveNumberSchema,
  sizeFormat: sizeFormatSchema,
  sizeBasis: sizeBasisSchema,
  spread: positiveNumberSchema,
  depthMin: finiteNumberSchema,
  depthMax: finiteNumberSchema,
  rotationRange: nonNegativeNumberSchema,
  tiltRange: nonNegativeNumberSchema,
  rotateBasis: rotateBasisSchema,
  rotationValue: finiteNumberSchema,
  rotations: z.array(rotationEntrySchema).min(1, 'Rotations requires at least one entry.'),
  opacityMin: opacityNumberSchema,
  opacityMax: opacityNumberSchema,
  ambientLight: nonNegativeNumberSchema,
  keyLightIntensity: nonNegativeNumberSchema,
  fillLightIntensity: nonNegativeNumberSchema,
  driftSpeed: finiteNumberSchema,
  palette: z
    .array(z.union([colorSchema, paletteColorSchema]))
    .min(1, 'Palette requires at least one color.')
    .transform((entries) => normalizePalette(entries, [])),
  fillBasis: fillBasisSchema,
  strokeBasis: strokeBasisSchema,
  strokeColor: colorSchema,
  lineWidth: nonNegativeNumberSchema,
  lineFormat: lineFormatSchema,
  lineBasis: lineBasisSchema,
  backgroundTop: colorSchema,
  backgroundBottom: colorSchema,
  accentColor: colorSchema,
  fillColor: colorSchema,
  fogNear: nonNegativeNumberSchema,
  fogFar: nonNegativeNumberSchema,
  placementMode: placementModeSchema,
  bandCount: z.coerce.number().int().min(1),
  templateExampleId: z
    .string()
    .trim()
    .min(1)
    .transform((value) => resolveTemplateExampleId(value)),
  templateDocument: templateDocumentSchema.optional()
}) satisfies z.ZodType<SketchParams>;

export const partialSketchParamsSchema = sketchParamsSchema.partial();

export const sketchDesignRowSchema = z.object({
  id: z.string().trim().min(1),
  visible: z.boolean(),
  params: partialSketchParamsSchema
});

export const sketchDesignRowsByGroupSchema = z.object({
  layout: z.array(sketchDesignRowSchema).optional(),
  palette: z.array(sketchDesignRowSchema).optional(),
  size: z.array(sketchDesignRowSchema).optional(),
  fill: z.array(sketchDesignRowSchema).optional(),
  stroke: z.array(sketchDesignRowSchema).optional(),
  line: z.array(sketchDesignRowSchema).optional(),
  rotate: z.array(sketchDesignRowSchema).optional()
});

export const layerOverridesSchema = z.object({
  layout: z.boolean(),
  palette: z.boolean(),
  size: z.boolean(),
  fill: z.boolean(),
  stroke: z.boolean(),
  line: z.boolean(),
  rotate: z.boolean()
}) satisfies z.ZodType<LayerOverrides>;

export const sketchLayerSchema = z.object({
  id: z.string().trim().min(1),
  name: z.string().trim().min(1),
  visible: z.boolean(),
  overrides: layerOverridesSchema.optional(),
  params: partialSketchParamsSchema,
  designRows: sketchDesignRowsByGroupSchema.optional(),
  ...layerFrameSchema
}) satisfies z.ZodType<SketchLayer>;

export const scriptTriangleSpecSchema = z.object({
  x: finiteNumberSchema,
  y: finiteNumberSchema,
  z: finiteNumberSchema,
  size: positiveNumberSchema.optional(),
  width: positiveNumberSchema,
  height: positiveNumberSchema,
  rotationX: finiteNumberSchema,
  rotationY: finiteNumberSchema,
  rotationZ: finiteNumberSchema,
  color: colorSchema,
  opacity: opacityNumberSchema,
  strokeColor: colorSchema.optional(),
  lineWidth: nonNegativeNumberSchema.optional()
}) satisfies z.ZodType<ScriptTriangleSpec>;

export const sketchScriptResultSchema = z.object({
  type: sketchTypeSchema.optional(),
  params: partialSketchParamsSchema.optional(),
  triangles: z.array(scriptTriangleSpecSchema).optional()
}) satisfies z.ZodType<SketchScriptResult>;

export const sketchDocumentSchema = z.object({
  id: z.string().trim().min(1),
  name: z.string().trim().min(1),
  description: z.string(),
  type: sketchTypeSchema,
  editorMode: sketchEditorModeSchema,
  script: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
  params: sketchParamsSchema,
  designRows: sketchDesignRowsByGroupSchema.optional(),
  layers: z.array(sketchLayerSchema).optional(),
  activeLayerId: z.string().optional(),
  export: sketchExportSettingsSchema.optional()
}) satisfies z.ZodType<SketchDocument>;

export const sketchDraftSchema = z.object({
  name: z.string().trim().min(1, 'Sketch name is required.'),
  description: z.string(),
  type: sketchTypeSchema,
  editorMode: sketchEditorModeSchema,
  script: z.string(),
  params: sketchParamsSchema,
  designRows: sketchDesignRowsByGroupSchema.optional(),
  layers: z.array(sketchLayerSchema).min(1),
  activeLayerId: z.string().trim().min(1),
  export: sketchExportSettingsSchema
}) satisfies z.ZodType<SketchDraft>;

const sketchLayerInputFields = {
  designRows: sketchDesignRowsByGroupSchema.optional(),
  layers: z.array(sketchLayerSchema).min(1).optional(),
  activeLayerId: z.string().trim().min(1).optional()
};

export const createSketchInputSchema = z.object({
  name: z.string().trim().min(1, 'Sketch name is required.'),
  description: z.string().default(''),
  type: sketchTypeSchema,
  editorMode: sketchEditorModeSchema.optional(),
  script: z.string().optional(),
  params: partialSketchParamsSchema.optional(),
  ...sketchLayerInputFields,
  export: sketchExportSettingsSchema.partial().optional()
}) satisfies z.ZodType<CreateSketchInput>;

export const updateSketchInputSchema = z.object({
  name: z.string().trim().min(1, 'Sketch name is required.'),
  description: z.string(),
  type: sketchTypeSchema,
  editorMode: sketchEditorModeSchema,
  script: z.string(),
  params: sketchParamsSchema,
  ...sketchLayerInputFields,
  export: sketchExportSettingsSchema.optional()
}) satisfies z.ZodType<UpdateSketchInput>;

export const renameSketchInputSchema = z.object({
  name: z.string().trim().min(1, 'Sketch name is required.')
}) satisfies z.ZodType<RenameSketchInput>;

export const duplicateSketchInputSchema = z.object({
  name: z.string().trim().min(1, 'Sketch name is required.')
}) satisfies z.ZodType<DuplicateSketchInput>;

/** On-disk layer rows may omit newer params; mergeSketchParams fills defaults on load. */
const persistedSketchLayerSchema = z.object({
  id: z.string().trim().min(1),
  name: z.string().trim().min(1),
  visible: z.boolean(),
  overrides: layerOverridesSchema.optional(),
  params: partialSketchParamsSchema,
  designRows: sketchDesignRowsByGroupSchema.optional(),
  ...layerFrameSchema
});

const persistedSketchFileSchema = z
  .object({
    id: z.string().optional(),
    name: z.string().optional(),
    description: z.string().optional(),
    type: sketchTypeSchema,
    editorMode: sketchEditorModeSchema.optional(),
    script: z.string().optional(),
    createdAt: z.string().optional(),
    updatedAt: z.string().optional(),
    params: partialSketchParamsSchema.optional(),
    designRows: sketchDesignRowsByGroupSchema.optional(),
    layers: z.array(persistedSketchLayerSchema).optional(),
    activeLayerId: z.string().optional(),
    export: sketchExportSettingsSchema.partial().optional()
  })
  .passthrough();

function firstErrorMessage(error: z.ZodError, fallback: string): string {
  return error.issues[0]?.message ?? fallback;
}

export function parseCreateSketchInput(value: unknown): CreateSketchInput {
  const result = createSketchInputSchema.safeParse(value);
  if (!result.success) {
    throw new Error(firstErrorMessage(result.error, 'Invalid create sketch input.'));
  }

  return result.data;
}

export function parseUpdateSketchInput(value: unknown): UpdateSketchInput {
  const result = updateSketchInputSchema.safeParse(value);
  if (!result.success) {
    throw new Error(firstErrorMessage(result.error, 'Invalid update sketch input.'));
  }

  return result.data;
}

export function parseRenameSketchInput(value: unknown): RenameSketchInput {
  const result = renameSketchInputSchema.safeParse(value);
  if (!result.success) {
    throw new Error(firstErrorMessage(result.error, 'Invalid rename sketch input.'));
  }

  return result.data;
}

export function parseDuplicateSketchInput(value: unknown): DuplicateSketchInput {
  const result = duplicateSketchInputSchema.safeParse(value);
  if (!result.success) {
    throw new Error(firstErrorMessage(result.error, 'Invalid duplicate sketch input.'));
  }

  return result.data;
}

export function formatSketchSourceJson(document: SketchDocument): string {
  return `${JSON.stringify(document, null, 2)}\n`;
}

export function parseSketchSourceJson(text: string): SketchDocument {
  let value: unknown;

  try {
    value = JSON.parse(text);
  } catch {
    throw new Error('Invalid JSON.');
  }

  return parsePersistedSketchDocument(value);
}

export function parsePersistedSketchDocument(value: unknown): SketchDocument {
  const result = persistedSketchFileSchema.safeParse(value);
  if (!result.success) {
    throw new Error(firstErrorMessage(result.error, 'Invalid sketch file.'));
  }

  const raw = result.data;
  const normalizedId = normalizeSketchId(raw.id ?? raw.name ?? '');
  if (!normalizedId) {
    throw new Error('Invalid sketch id.');
  }

  const params = mergeSketchParams(raw.type, raw.params);
  const normalized = normalizeSketchLayers(raw.type, params, raw.layers, raw.activeLayerId);

  const documentCandidate: SketchDocument = {
    id: normalizedId,
    name: (raw.name ?? normalizedId).trim() || normalizedId,
    description: raw.description ?? '',
    type: raw.type,
    editorMode: raw.editorMode ?? 'form',
    script: typeof raw.script === 'string' && raw.script.trim() ? raw.script : buildDefaultScript(raw.type),
    createdAt: raw.createdAt ?? new Date().toISOString(),
    updatedAt: raw.updatedAt ?? new Date().toISOString(),
    params: normalized.params,
    designRows: raw.designRows,
    layers: normalized.layers,
    activeLayerId: normalized.activeLayerId,
    export: mergeExportSettings(raw.export)
  };

  return sketchDocumentSchema.parse(documentCandidate);
}
