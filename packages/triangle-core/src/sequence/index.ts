/** Node-only sequence / encode APIs (PNG render, ffmpeg, gifenc). Not for the browser bundle. */
export {
  type EncodeGifBytesInput,
  type EncodeGifInput,
  type EncodeLongLoopResult,
  type EncodeSequenceInput,
  type EncodeSequenceResult,
  encodeGif,
  encodeGifBytes,
  encodeSequence,
  FFMPEG_ENCODE_MISSING_MESSAGE
} from './encode.js';
export {
  buildConcatArgs,
  buildYoutubeMp4Args,
  type ConcatArgsInput,
  chooseKeyint,
  type EncodeYoutubeLongLoopInput,
  type EncodeYoutubeLongLoopResult,
  type EncodeYoutubeMp4Input,
  type EncodeYoutubeMp4Result,
  LONG_LOOP_WARN_BYTES,
  type LongLoopPlan,
  MAX_LOOP_HOURS,
  MAX_LOOP_REPEATS,
  planLongLoop,
  planLoopRepeats,
  planYoutubeFps,
  RENDER_BUDGET_PIXELS,
  renderBudgetWarnings,
  type YoutubeFpsPlan,
  type YoutubeMp4ArgsInput
} from './encode-youtube.js';
export { fitPngBytes, pngBytesToDataUri } from './fit-png.js';
export { FFMPEG_MISSING_MESSAGE, type FrameList, listFrames } from './frame-source.js';
export {
  clampGifDelayCs,
  clampGifDelayMs,
  delayCsToMs,
  delayMsToCs,
  MIN_GIF_DELAY_CS,
  RETILE_GIF_FPS_MAX,
  resolveGifEncodeDelaysMs
} from './gif-timing.js';
export { pingPongFrames, pingPongOrder } from './ping-pong.js';
export {
  DEFAULT_LOOP_FPS,
  DEFAULT_LOOP_FRAMES,
  LOOP_FRAME_CAP,
  LOOP_WARN_FRAMES,
  LOOP_WARN_PIXELS,
  type LoopFrameRecord,
  type LoopManifest,
  loopValues,
  loopWarnings,
  type RunLoopInput,
  type RunLoopResult,
  runLoop
} from './run-loop.js';
export {
  assertSequenceFps,
  assertSequenceLayers,
  assertSequenceOutputBudget,
  assertSequenceRecipe,
  DEFAULT_SEQUENCE_FPS,
  HOSTED_SEQUENCE_FRAME_CAP,
  HOSTED_SEQUENCE_FRAME_MAX_BYTES,
  HOSTED_SEQUENCE_OUTPUT_MAX_BYTES,
  HOSTED_SEQUENCE_TOTAL_MAX_BYTES,
  type RunSequenceFromFramesInput,
  type RunSequenceInput,
  type RunSequenceResult,
  runSequence,
  runSequenceFromFrames,
  SEQUENCE_FRAME_CAP,
  type SequenceFrameRecord,
  type SequenceManifest,
  type SequenceSourceFrame,
  sequenceInjectLayers
} from './run-sequence.js';
export { frameSeed, SEED_MODES, type SeedMode } from './seed-mode.js';
