export {
  assertReleasedEngine,
  CLI_RERENDER_RECOVERY_HINT,
  isReleasedEngine,
  MCP_RERENDER_RECOVERY_HINT,
  MissingEngineError,
  RELEASED_ENGINE_VERSIONS,
  type ReleasedEngineVersion,
  UNRESOLVED_ENGINE_PIN,
  UnresolvedEnginePinError
} from './engines.js';
export {
  createFieldEvaluator,
  evaluateField,
  fbmNoise2D,
  hashFieldSeed,
  valueNoise2D
} from './fields/index.js';
export { generate, generatePinned } from './generate.js';
export { MAX_PNG_BASE64_CHARS, MAX_PNG_DECODED_BYTES, MAX_PNG_EDGE } from './image/png-data-uri.js';
export {
  type SketchImportResult,
  type SketchImportWarning,
  sketchDocumentToRecipe
} from './import/sketch-document-to-recipe.js';
export { newSeed } from './random.js';
export {
  asPaletteEntries,
  assertEngineFeatureGates,
  assertFieldsForEngine,
  assertItemBudget,
  assertLayoutForEngine,
  assertPngLimitsForEngine,
  DESIGN_LIST_ENGINE_VERSION,
  DESIGN_LIST_LIMIT,
  ENGINE_FEATURE_GATES,
  type EngineFeatureGate,
  engineAppliesItemBudget,
  engineSupportsDesignLists,
  engineSupportsFields,
  engineSupportsLayerTransformRotate,
  engineSupportsPaintLists,
  engineSupportsStructuredLayouts,
  engineSupportsTessellateAngle,
  engineSupportsWeightedPalettes,
  engineUsesDecodedPngLimit,
  engineVersionAtLeast,
  FIELDS_ENGINE_VERSION,
  ITEM_BUDGET,
  LAYER_TRANSFORM_ROTATE_ENGINE_VERSION,
  LEGACY_MAX_PNG_BASE64_CHARS,
  layerItemCount,
  layerPaintedItemCount,
  layerPaintPolygonsPerItem,
  layerTransformRotateDegrees,
  layerUsesDesignLists,
  layerUsesPaintLists,
  layerUsesWeightedPalettes,
  normalizePaletteEntries,
  PAINT_LIST_ENGINE_VERSION,
  type PaletteEntry,
  PNG_DECODED_LIMIT_ENGINE,
  paletteColors,
  paletteEntry,
  paletteEntryColors,
  paletteHasWeightedEntries,
  parseRecipe,
  pickWeightedPaletteColor,
  type Recipe,
  type RecipeDesigns,
  RecipeError,
  type RecipeLayer,
  resolveStackedDesigns,
  SIERPINSKI_ENGINE_VERSION,
  SINGLE_VALUED_DESIGN_LIST_KEYS,
  STRUCTURED_LAYOUT_ENGINE_VERSION,
  sierpinskiItemCount,
  TESSELLATE_ANGLE_ENGINE_VERSION,
  tessellateAngleDegrees,
  tessellateCoverageSize,
  topmostVisibleEntry,
  WEIGHTED_PALETTE_ENGINE_VERSION,
  type WeightedPaletteEntry,
  weightedPaletteEntry
} from './recipe/parse-recipe.js';
export { type BaseSceneLookup, resolveRecipeBase } from './recipe/resolve-base.js';
export {
  type FieldDesign,
  type FieldTarget,
  hexColor,
  type RecipeV1Input,
  recipeV1
} from './recipe/schema-v1.js';
export type { SharedRecipeInput } from './recipe/shared-designs.js';
export {
  type RecipeValidation,
  type RecipeWarning,
  recipeWarnings,
  validateRecipe
} from './recipe/validate-recipe.js';
export {
  EXPORT_WIDTH_MAX,
  EXPORT_WIDTH_MIN,
  ExportWidthError,
  isExportPixelWidth,
  parseExportPixelWidth
} from './render/export-width.js';
export {
  findPrintPreset,
  PRINT_BLEED_INCHES,
  PRINT_CROP_MARK_INCHES,
  PRINT_DPI_DEFAULT,
  PRINT_DPI_MAX,
  PRINT_DPI_MIN,
  PRINT_MAX_DIMENSION,
  PRINT_PNG_MAX_PIXELS,
  PRINT_PRESET_IDS,
  PRINT_PRESETS,
  type PrintOrientation,
  type PrintPreset,
  type PrintPresetId,
  type PrintPresetUnit,
  type PrintSize,
  PrintSizeError,
  type PrintSizeInput,
  type PrintSizeOptions,
  type PrintSizeSpec,
  resolvePrintSize
} from './render/print-size.js';
export { type PlotSvgOptions, renderPlotSvg } from './render/render-plot-svg.js';
export { type PrintSvgOptions, type PrintSvgUnit, renderPrintSvg } from './render/render-print.js';
export { renderSvg } from './render/render-svg.js';
export { SizeSvgError, sizeSvg, svgAtPixelWidth } from './render/size-svg.js';
export type { LockTrait, Scene, SceneBlend, SceneItem, SceneLayer } from './scene.js';
export { parseSceneItemId, sceneItemId, sceneItemSlotKey } from './scene.js';
export { pingPongFrames, pingPongOrder } from './sequence/ping-pong.js';
export { frameSeed, SEED_MODES, type SeedMode } from './sequence/seed-mode.js';
export { applyToneHex, pixelConditionMatches, srgb8ToOklab } from './tone.js';
export { CURRENT_SCHEMA_VERSION, ENGINE_VERSION, SCENE_VERSION } from './version.js';
