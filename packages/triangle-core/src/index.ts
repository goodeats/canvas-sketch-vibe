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
export { generate, generatePinned } from './generate.js';
export { newSeed } from './random.js';
export {
  assertItemBudget,
  engineAppliesItemBudget,
  ITEM_BUDGET,
  parseRecipe,
  type Recipe,
  type RecipeDesigns,
  RecipeError,
  type RecipeLayer
} from './recipe/parse-recipe.js';
export { type RecipeV1Input, recipeV1 } from './recipe/schema-v1.js';
export { renderSvg } from './render/render-svg.js';
export type { Scene, SceneBlend, SceneItem, SceneLayer } from './scene.js';
export {
  type EncodeGifBytesInput,
  type EncodeGifInput,
  type EncodeSequenceInput,
  type EncodeSequenceResult,
  encodeGif,
  encodeGifBytes,
  encodeSequence,
  FFMPEG_ENCODE_MISSING_MESSAGE
} from './sequence/encode.js';
export {
  assertSequenceFps,
  assertSequenceRecipe,
  DEFAULT_SEQUENCE_FPS,
  HOSTED_SEQUENCE_FRAME_CAP,
  HOSTED_SEQUENCE_FRAME_MAX_BYTES,
  HOSTED_SEQUENCE_TOTAL_MAX_BYTES,
  type RunSequenceFromFramesInput,
  type RunSequenceInput,
  type RunSequenceResult,
  runSequence,
  runSequenceFromFrames,
  SEQUENCE_FRAME_CAP,
  type SequenceFrameRecord,
  type SequenceManifest,
  type SequenceSourceFrame
} from './sequence/run-sequence.js';
export { CURRENT_SCHEMA_VERSION, ENGINE_VERSION, SCENE_VERSION } from './version.js';
