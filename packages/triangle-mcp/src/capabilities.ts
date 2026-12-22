import {
  ENGINE_VERSION,
  ITEM_BUDGET,
  MAX_PNG_BASE64_CHARS,
  MAX_PNG_DECODED_BYTES,
  MAX_PNG_EDGE,
  recipeV1
} from '@canvas-sketch-vibe/triangle-core';
import { ENGINE_RELEASES } from '@canvas-sketch-vibe/triangle-core/engine-info';

const { canvas, layers } = recipeV1.shape;
const { width, height } = canvas.shape;
const { designs } = layers.element.shape;

export const capabilities = {
  engineVersion: ENGINE_VERSION,
  limits: {
    canvasWidthPx: { min: width.minValue, max: width.maxValue },
    canvasHeightPx: { min: height.minValue, max: height.maxValue },
    maxItems: ITEM_BUDGET,
    embeddedPng: {
      maxEdgePx: MAX_PNG_EDGE,
      maxDecodedBytes: MAX_PNG_DECODED_BYTES,
      maxBase64Chars: MAX_PNG_BASE64_CHARS
    }
  },
  layoutStyles: designs.shape.layout.options.map((option) => option.shape.style.value),
  designTypes: designs.keyof().options,
  recentFeatures: ENGINE_RELEASES.slice(-5)
    .reverse()
    .map(({ version, title }) => ({ version, title }))
};
