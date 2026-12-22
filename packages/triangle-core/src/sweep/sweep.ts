import { assertReleasedEngine } from '../engines.js';
import { generate } from '../generate.js';
import { parseRecipe, type Recipe, RecipeError } from '../recipe/parse-recipe.js';
import { renderPng } from '../render/render-png.js';
import { renderSvg } from '../render/render-svg.js';
import type { Scene } from '../scene.js';
import { ENGINE_VERSION } from '../version.js';
import { labelHeight, labelRects } from './label-font.js';

export type SweepValue = string | number | boolean;

export interface SweepFrame {
  index: number;
  value: SweepValue;
  /** File name (not an absolute path) for this value's PNG. */
  file: string;
  scene: Scene;
  svg: string;
  png: Buffer;
}

export interface SweepContactSheet {
  file: string;
  png: Buffer;
  width: number;
  height: number;
  columns: number;
  rows: number;
  thumbnailWidth: number;
}

export interface SweepResult {
  param: string;
  seed: string;
  engineVersion: string;
  frames: SweepFrame[];
  contactSheet: SweepContactSheet;
}

export interface SweepOptions {
  /** Exact retained engine. Defaults to this build. */
  engineVersion?: string;
  /** Contact-sheet columns; defaults to 4 (capped at the value count). */
  columns?: number;
  /** Contact-sheet thumbnail width in pixels; defaults to 320 (capped at canvas width). */
  thumbnailWidth?: number;
}

export class SweepError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'SweepError';
  }
}

const CONTACT_SHEET_FILE = 'contact-sheet.png';
const DEFAULT_COLUMNS = 4;
const DEFAULT_THUMBNAIL_WIDTH = 320;
const SHEET_PADDING = 16;
const SHEET_GAP = 12;
const LABEL_AREA = 26;
const LABEL_PIXEL_SIZE = 2;
const FORBIDDEN_SEGMENTS = new Set(['__proto__', 'prototype', 'constructor']);

type JsonObject = Record<string, unknown>;

function isObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Split `layers.0.designs.size.max` into property/index segments. */
export function splitSweepPath(path: string): Array<string | number> {
  const trimmed = path.trim();
  if (trimmed.length === 0) {
    throw new SweepError(
      'sweep: --param needs a dot-separated recipe path, for example layers.0.designs.size.max'
    );
  }
  return trimmed.split('.').map((segment) => {
    if (segment.length === 0) {
      throw new SweepError(`sweep: --param "${path}" has an empty segment`);
    }
    if (!/^[A-Za-z0-9_-]+$/.test(segment)) {
      throw new SweepError(
        `sweep: --param "${path}" has an unsupported segment "${segment}"; use dot-separated keys and array indexes`
      );
    }
    if (FORBIDDEN_SEGMENTS.has(segment)) {
      throw new SweepError(`sweep: --param "${path}" is not a safe recipe path`);
    }
    return /^\d+$/.test(segment) ? Number(segment) : segment;
  });
}

function stepInto(cursor: unknown, segment: string | number, path: string): unknown {
  if (Array.isArray(cursor)) {
    if (typeof segment !== 'number' || segment >= cursor.length) {
      throw new SweepError(`sweep: --param "${path}" does not exist (array index ${String(segment)})`);
    }
    return cursor[segment];
  }
  if (isObject(cursor)) {
    const key = String(segment);
    if (!Object.hasOwn(cursor, key)) {
      throw new SweepError(`sweep: --param "${path}" does not exist (missing "${key}")`);
    }
    return cursor[key];
  }
  throw new SweepError(`sweep: --param "${path}" cannot be read past "${String(segment)}"`);
}

export function resolveTarget(recipe: JsonObject, segments: Array<string | number>, path: string): unknown {
  let cursor: unknown = recipe;
  for (const segment of segments) cursor = stepInto(cursor, segment, path);
  return cursor;
}

export function setTarget(
  recipe: JsonObject,
  segments: Array<string | number>,
  path: string,
  value: SweepValue
): void {
  let cursor: unknown = recipe;
  for (const segment of segments.slice(0, -1)) cursor = stepInto(cursor, segment, path);
  const last = segments.at(-1);
  if (last === undefined) throw new SweepError(`sweep: --param "${path}" is empty`);

  if (Array.isArray(cursor)) {
    if (typeof last !== 'number' || last >= cursor.length) {
      throw new SweepError(`sweep: --param "${path}" does not exist (array index ${String(last)})`);
    }
    cursor[last] = value;
    return;
  }
  if (!isObject(cursor)) {
    throw new SweepError(`sweep: --param "${path}" cannot be written at "${String(last)}"`);
  }
  cursor[String(last)] = value;
}

function showValue(value: unknown): string {
  return JSON.stringify(value) ?? String(value);
}

/** Coerce a CLI token to the type of the recipe value it replaces. */
export function coerceSweepValue(current: unknown, value: unknown, path: string): SweepValue {
  if (typeof current === 'number') {
    const number = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
    if (typeof number !== 'number' || !Number.isFinite(number)) {
      throw new SweepError(
        `sweep: value ${showValue(value)} for "${path}" is not a finite number (the recipe value is a number)`
      );
    }
    return number;
  }

  if (typeof current === 'boolean') {
    if (typeof value === 'boolean') return value;
    if (value === 'true') return true;
    if (value === 'false') return false;
    throw new SweepError(
      `sweep: value ${showValue(value)} for "${path}" is not true or false (the recipe value is a boolean)`
    );
  }

  if (typeof current === 'string') {
    if (typeof value === 'string') return value;
    if (typeof value === 'number' && Number.isFinite(value)) return String(value);
    if (typeof value === 'boolean') return String(value);
    throw new SweepError(
      `sweep: value ${showValue(value)} for "${path}" cannot replace a string recipe value`
    );
  }

  throw new SweepError(
    `sweep: --param "${path}" must point at a number, string, or boolean; this recipe value is ${showValue(current)}`
  );
}

function pngSize(png: Buffer): { width: number; height: number } {
  return { width: png.readUInt32BE(16), height: png.readUInt32BE(20) };
}

function valueSlug(value: SweepValue): string {
  const slug = String(value)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return slug.length > 0 ? slug : 'value';
}

function truncateLabel(text: string, maxCharacters: number): string {
  if (text.length <= maxCharacters) return text;
  return `${text.slice(0, Math.max(1, maxCharacters - 2))}..`;
}

export function buildContactSheet(
  frames: Array<{ value: SweepValue; svg: string }>,
  canvas: { width: number; height: number },
  options: { columns?: number; thumbnailWidth?: number }
): SweepContactSheet {
  const columns = Math.min(options.columns ?? DEFAULT_COLUMNS, frames.length);
  if (!Number.isInteger(columns) || columns < 1) {
    throw new SweepError('sweep: contact-sheet columns must be a positive integer');
  }
  const thumbnailWidth = Math.min(options.thumbnailWidth ?? DEFAULT_THUMBNAIL_WIDTH, canvas.width);
  if (!Number.isInteger(thumbnailWidth) || thumbnailWidth < 1) {
    throw new SweepError('sweep: contact-sheet thumbnail width must be a positive integer');
  }

  const thumbnails = frames.map((frame) => renderPng(frame.svg, { width: thumbnailWidth }));
  const first = thumbnails[0];
  if (first === undefined) throw new SweepError('sweep: no values to draw');
  const { width: cellWidth, height: cellHeight } = pngSize(first);

  const rows = Math.ceil(frames.length / columns);
  const sheetWidth = SHEET_PADDING * 2 + columns * cellWidth + (columns - 1) * SHEET_GAP;
  const sheetHeight = SHEET_PADDING * 2 + rows * (cellHeight + LABEL_AREA) + (rows - 1) * SHEET_GAP;
  const maxLabelCharacters = Math.max(1, Math.floor((cellWidth - 4) / ((5 + 1) * LABEL_PIXEL_SIZE)));

  const cells = frames.map((frame, index) => {
    const column = index % columns;
    const row = Math.floor(index / columns);
    const x = SHEET_PADDING + column * (cellWidth + SHEET_GAP);
    const y = SHEET_PADDING + row * (cellHeight + LABEL_AREA + SHEET_GAP);
    const label = truncateLabel(String(frame.value), maxLabelCharacters);
    const png = thumbnails[index];
    if (png === undefined) throw new SweepError(`sweep: missing thumbnail ${index}`);
    return [
      `<image href="data:image/png;base64,${png.toString('base64')}" x="${x}" y="${y}" width="${cellWidth}" height="${cellHeight}" preserveAspectRatio="none"/>`,
      `<rect x="${x}" y="${y + cellHeight}" width="${cellWidth}" height="${LABEL_AREA}" fill="#181818"/>`,
      labelRects(label, {
        x: x + 6,
        y: y + cellHeight + Math.floor((LABEL_AREA - labelHeight(LABEL_PIXEL_SIZE)) / 2),
        pixelSize: LABEL_PIXEL_SIZE,
        fill: '#f2f2f2'
      })
    ].join('');
  });

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${sheetWidth}" height="${sheetHeight}" viewBox="0 0 ${sheetWidth} ${sheetHeight}"><rect width="${sheetWidth}" height="${sheetHeight}" fill="#111111"/>${cells.join('')}</svg>`;

  return {
    file: CONTACT_SHEET_FILE,
    png: renderPng(svg),
    width: sheetWidth,
    height: sheetHeight,
    columns,
    rows,
    thumbnailWidth
  };
}

/**
 * Hold one seed and vary one recipe path across values. Generates every frame and a
 * labeled contact-sheet PNG in memory; writes nothing. The caller owns output paths.
 */
export function sweep(
  recipe: Recipe,
  seed: string,
  path: string,
  values: readonly unknown[],
  options: SweepOptions = {}
): SweepResult {
  if (values.length === 0) {
    throw new SweepError('sweep: --values needs at least one value');
  }

  const engineVersion = options.engineVersion ?? ENGINE_VERSION;
  assertReleasedEngine(engineVersion);

  const segments = splitSweepPath(path);
  const base = recipe as unknown as JsonObject;
  const current = resolveTarget(base, segments, path);
  if (current === null || current === undefined || typeof current === 'object') {
    throw new SweepError(
      `sweep: --param "${path}" must point at a number, string, or boolean; this recipe value is ${showValue(current)}`
    );
  }

  const typedValues = values.map((value) => coerceSweepValue(current, value, path));
  const frames: SweepFrame[] = typedValues.map((value, index) => {
    const next = structuredClone(base);
    setTarget(next, segments, path, value);

    let nextRecipe: Recipe;
    try {
      nextRecipe = parseRecipe(next);
    } catch (error) {
      if (error instanceof RecipeError) {
        throw new SweepError(`sweep: value ${showValue(value)} is invalid for "${path}": ${error.message}`, {
          cause: error
        });
      }
      throw error;
    }

    const scene = generate(nextRecipe, seed, engineVersion);
    const svg = renderSvg(scene);
    return {
      index,
      value,
      file: `sweep-${String(index).padStart(4, '0')}-${valueSlug(value)}.png`,
      scene,
      svg,
      png: renderPng(svg)
    };
  });

  return {
    param: path,
    seed,
    engineVersion,
    frames,
    contactSheet: buildContactSheet(frames, recipe.canvas, options)
  };
}
