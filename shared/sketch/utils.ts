import { placementModes, sketchTypes } from './constants.js';
import { getDefaultSketchParams } from './defaults.js';
import { isFillBasis } from './fill-color.js';
import { isLayoutStyle } from './layout.js';
import { isLineBasis, isLineFormat } from './line.js';
import { normalizePalette } from './palette.js';
import { isRotateBasis, normalizeRotationEntry } from './rotate.js';
import { isSizeBasis, isSizeFormat } from './size.js';
import { isStrokeBasis } from './stroke-color.js';
import { resolveTemplateExampleId } from './template-selection.js';
import type { PlacementMode, SketchEditorMode, SketchParams, SketchType } from './types.js';

export function mergeSketchParams(type: SketchType, incoming?: Partial<SketchParams>): SketchParams {
  const defaults = getDefaultSketchParams(type);
  if (!incoming) {
    return defaults;
  }

  const placementMode = incoming.placementMode;
  const legacySize = incoming.sizeFormat === undefined;
  const legacyRotate = incoming.rotateBasis === undefined;
  const legacyLayout = incoming.layoutStyle === undefined;

  return {
    ...defaults,
    ...incoming,
    palette: normalizePalette(incoming.palette, defaults.palette),
    fillBasis: isFillBasis(incoming.fillBasis) ? incoming.fillBasis : defaults.fillBasis,
    strokeBasis: isStrokeBasis(incoming.strokeBasis) ? incoming.strokeBasis : defaults.strokeBasis,
    strokeColor:
      typeof incoming.strokeColor === 'string' &&
      /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(incoming.strokeColor)
        ? incoming.strokeColor
        : defaults.strokeColor,
    lineWidth:
      typeof incoming.lineWidth === 'number' && Number.isFinite(incoming.lineWidth) && incoming.lineWidth >= 0
        ? incoming.lineWidth
        : defaults.lineWidth,
    lineFormat: isLineFormat(incoming.lineFormat) ? incoming.lineFormat : defaults.lineFormat,
    lineBasis: isLineBasis(incoming.lineBasis) ? incoming.lineBasis : defaults.lineBasis,
    sizeFormat: isSizeFormat(incoming.sizeFormat)
      ? incoming.sizeFormat
      : legacySize
        ? 'pixel'
        : defaults.sizeFormat,
    sizeBasis: isSizeBasis(incoming.sizeBasis) ? incoming.sizeBasis : defaults.sizeBasis,
    rotateBasis: isRotateBasis(incoming.rotateBasis)
      ? incoming.rotateBasis
      : legacyRotate
        ? 'random'
        : defaults.rotateBasis,
    rotationValue:
      typeof incoming.rotationValue === 'number' && Number.isFinite(incoming.rotationValue)
        ? incoming.rotationValue
        : defaults.rotationValue,
    rotations: (() => {
      if (!Array.isArray(incoming.rotations) || incoming.rotations.length === 0) {
        return defaults.rotations;
      }

      const normalized = incoming.rotations
        .map((value) => normalizeRotationEntry(value))
        .filter((value): value is SketchParams['rotations'][number] => value != null);

      return normalized.length > 0 ? normalized : defaults.rotations;
    })(),
    layoutStyle: isLayoutStyle(incoming.layoutStyle)
      ? incoming.layoutStyle
      : legacyLayout
        ? 'random'
        : defaults.layoutStyle,
    layoutRows:
      typeof incoming.layoutRows === 'number' && Number.isFinite(incoming.layoutRows)
        ? incoming.layoutRows
        : defaults.layoutRows,
    layoutColumns:
      typeof incoming.layoutColumns === 'number' && Number.isFinite(incoming.layoutColumns)
        ? incoming.layoutColumns
        : defaults.layoutColumns,
    placementMode: isPlacementMode(placementMode) ? placementMode : defaults.placementMode,
    templateExampleId: resolveTemplateExampleId(incoming.templateExampleId)
  };
}

export function normalizeSketchId(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function isPlacementMode(value: unknown): value is PlacementMode {
  return typeof value === 'string' && value in placementModes;
}

export function isSketchType(value: string): value is SketchType {
  return value in sketchTypes;
}

export function isSketchEditorMode(value: unknown): value is SketchEditorMode {
  return value === 'form' || value === 'script' || value === 'json';
}

export function sortSketchesByUpdatedAt<T extends { updatedAt: string }>(sketches: T[]): T[] {
  return [...sketches].sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));
}
