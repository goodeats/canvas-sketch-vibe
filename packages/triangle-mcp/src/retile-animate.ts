import { createHash } from 'node:crypto';
import { parseRecipe, type Recipe, RecipeError } from '@canvas-sketch-vibe/triangle-core';
import { McpCallerError } from './mcp-caller-error.js';

const FORBIDDEN_SEGMENTS = new Set(['__proto__', 'prototype', 'constructor']);
const EASINGS = ['linear', 'ease-in', 'ease-out', 'ease-in-out', 'smootherstep'] as const;
const MODES = ['loop', 'pingpong', 'random'] as const;

export type RetileAnimateEasing = (typeof EASINGS)[number];
export type RetileAnimateMode = (typeof MODES)[number];

export interface RetileAnimateValues {
  path: string;
  values: unknown[];
  mode: RetileAnimateMode;
  every?: number;
}

export interface RetileAnimateRamp {
  path: string;
  from: number;
  to: number;
  easing?: RetileAnimateEasing;
}

export type RetileAnimateEntry = RetileAnimateValues | RetileAnimateRamp;

type JsonObject = Record<string, unknown>;
type PathSegment = string | number;

function isObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isValuesEntry(entry: RetileAnimateEntry): entry is RetileAnimateValues {
  return 'values' in entry;
}

function showValue(value: unknown): string {
  return JSON.stringify(value) ?? String(value);
}

function splitPath(path: string): PathSegment[] {
  const trimmed = path.trim();
  if (trimmed.length === 0) {
    throw new McpCallerError('triangle retile_gif: animate path must be a dot-separated recipe path');
  }
  return trimmed.split('.').map((segment) => {
    if (segment.length === 0) {
      throw new McpCallerError(`triangle retile_gif: animate path "${path}" has an empty segment`);
    }
    if (!/^[A-Za-z0-9_-]+$/.test(segment)) {
      throw new McpCallerError(
        `triangle retile_gif: animate path "${path}" has an unsupported segment "${segment}"`
      );
    }
    if (FORBIDDEN_SEGMENTS.has(segment)) {
      throw new McpCallerError(`triangle retile_gif: animate path "${path}" is not a safe recipe path`);
    }
    return /^\d+$/.test(segment) ? Number(segment) : segment;
  });
}

function cloneRecipe(recipe: Recipe): Recipe {
  return structuredClone(recipe);
}

function readPath(recipe: unknown, segments: PathSegment[], path: string): unknown {
  let cursor: unknown = recipe;
  for (const segment of segments) {
    if (Array.isArray(cursor)) {
      if (typeof segment !== 'number' || segment >= cursor.length) {
        throw new McpCallerError(
          `triangle retile_gif: animate path "${path}" does not exist (array index ${String(segment)})`
        );
      }
      cursor = cursor[segment];
      continue;
    }
    if (!isObject(cursor) || !Object.hasOwn(cursor, String(segment))) {
      throw new McpCallerError(`triangle retile_gif: animate path "${path}" is not a recipe field`);
    }
    cursor = cursor[String(segment)];
  }
  return cursor;
}

/**
 * Shallow-merge plain objects so a partial `{ columns: 30 }` at a layout path
 * keeps style/angle/jitter siblings instead of replacing the whole object.
 * Scalar writes (opacity, columns, …) replace as before.
 */
function mergeAssignedValue(existing: unknown, value: unknown): unknown {
  if (isObject(existing) && isObject(value)) {
    return { ...existing, ...value };
  }
  return value;
}

function setPath(recipe: JsonObject, segments: PathSegment[], path: string, value: unknown): void {
  let cursor: unknown = recipe;
  // Copy-on-write parents so nested writes never mutate a shared recipe object
  // that still backs another layer or frame (sibling fields stay on the clone).
  for (let index = 0; index < segments.length - 1; index++) {
    const segment = segments[index]!;
    if (Array.isArray(cursor)) {
      if (typeof segment !== 'number' || segment >= cursor.length) {
        throw new McpCallerError(
          `triangle retile_gif: animate path "${path}" does not exist (array index ${String(segment)})`
        );
      }
      const child = cursor[segment];
      const nextChild = Array.isArray(child) ? child.slice() : isObject(child) ? { ...child } : {};
      cursor[segment] = nextChild;
      cursor = nextChild;
      continue;
    }
    if (!isObject(cursor)) {
      throw new McpCallerError(`triangle retile_gif: animate path "${path}" cannot be written`);
    }
    const key = String(segment);
    const child = Object.hasOwn(cursor, key) ? cursor[key] : undefined;
    const nextChild = Array.isArray(child) ? child.slice() : isObject(child) ? { ...child } : {};
    cursor[key] = nextChild;
    cursor = nextChild;
  }
  const last = segments.at(-1);
  if (last === undefined) {
    throw new McpCallerError(`triangle retile_gif: animate path "${path}" is empty`);
  }
  if (Array.isArray(cursor)) {
    if (typeof last !== 'number' || last >= cursor.length) {
      throw new McpCallerError(
        `triangle retile_gif: animate path "${path}" does not exist (array index ${String(last)})`
      );
    }
    cursor[last] = mergeAssignedValue(cursor[last], value);
    return;
  }
  if (!isObject(cursor)) {
    throw new McpCallerError(`triangle retile_gif: animate path "${path}" cannot be written`);
  }
  const key = String(last);
  cursor[key] = mergeAssignedValue(cursor[key], value);
}

function ease(name: RetileAnimateEasing, t: number): number {
  const clamped = Math.min(1, Math.max(0, t));
  if (name === 'linear') return clamped;
  if (name === 'ease-in') return clamped * clamped;
  if (name === 'ease-out') return 1 - (1 - clamped) * (1 - clamped);
  if (name === 'ease-in-out') {
    return clamped < 0.5 ? 2 * clamped * clamped : 1 - (-2 * clamped + 2) ** 2 / 2;
  }
  return clamped * clamped * clamped * (clamped * (clamped * 6 - 15) + 10);
}

function pingPongIndex(step: number, length: number): number {
  if (length <= 1) return 0;
  const cycle = length * 2 - 2;
  const t = ((step % cycle) + cycle) % cycle;
  return t < length ? t : cycle - t;
}

function randomIndex(seed: string, path: string, step: number, length: number): number {
  const digest = createHash('sha256').update(`${seed}\0${path}\0${step}`).digest();
  return digest.readUInt32BE(0) % length;
}

function valueAt(entry: RetileAnimateEntry, frameIndex: number, frameCount: number, seed: string): unknown {
  if (isValuesEntry(entry)) {
    const every = entry.every ?? 1;
    const step = Math.floor(frameIndex / every);
    if (entry.mode === 'loop') return entry.values[step % entry.values.length];
    if (entry.mode === 'pingpong') return entry.values[pingPongIndex(step, entry.values.length)];
    return entry.values[randomIndex(seed, entry.path, step, entry.values.length)];
  }
  if (frameCount <= 1 || frameIndex <= 0) return entry.from;
  if (frameIndex >= frameCount - 1) return entry.to;
  const easing = entry.easing ?? 'linear';
  const t = frameIndex / (frameCount - 1);
  const raw = entry.from + (entry.to - entry.from) * ease(easing, t);
  // Integer endpoints (e.g. tessellate columns) stay integers mid-ramp so
  // parseRecipe accepts the value; float endpoints (opacity) keep fractions.
  if (Number.isInteger(entry.from) && Number.isInteger(entry.to)) {
    return Math.round(raw);
  }
  return raw;
}

function assertEntryShape(entry: RetileAnimateEntry, index: number): void {
  const label = `animate[${index}]`;
  if (typeof entry.path !== 'string' || entry.path.trim().length === 0) {
    throw new McpCallerError(`triangle retile_gif: ${label}.path must be a non-empty recipe path`);
  }
  const hasValues = 'values' in entry;
  const hasRamp = 'from' in entry || 'to' in entry || 'easing' in entry;
  if (hasValues === hasRamp) {
    throw new McpCallerError(
      `triangle retile_gif: ${label} must be either {path, values, mode, every} or {path, from, to, easing}`
    );
  }
  if (hasValues) {
    if (!Array.isArray(entry.values) || entry.values.length === 0) {
      throw new McpCallerError(`triangle retile_gif: ${label}.values must list at least one value`);
    }
    if (!MODES.includes(entry.mode)) {
      throw new McpCallerError(`triangle retile_gif: ${label}.mode must be loop, pingpong, or random`);
    }
    const every = entry.every ?? 1;
    if (!Number.isInteger(every) || every < 1) {
      throw new McpCallerError(`triangle retile_gif: ${label}.every must be an integer >= 1`);
    }
    return;
  }
  if (!Number.isFinite(entry.from) || !Number.isFinite(entry.to)) {
    throw new McpCallerError(`triangle retile_gif: ${label}.from and ${label}.to must be finite numbers`);
  }
  const easing = entry.easing ?? 'linear';
  if (!EASINGS.includes(easing)) {
    throw new McpCallerError(
      `triangle retile_gif: ${label}.easing must be linear, ease-in, ease-out, ease-in-out, or smootherstep`
    );
  }
}

function applyValue(recipe: Recipe, path: string, value: unknown): Recipe {
  const segments = splitPath(path);
  const next = cloneRecipe(recipe);
  setPath(next as unknown as JsonObject, segments, path, value);
  let parsed: Recipe;
  try {
    parsed = parseRecipe(next);
  } catch (error) {
    const detail = error instanceof RecipeError ? error.message : (error as Error).message;
    throw new McpCallerError(
      `triangle retile_gif: animate path "${path}" value ${showValue(value)} is invalid: ${detail}`
    );
  }
  // Unknown keys are stripped by the recipe schema, so a missing read-back means the path is not a field.
  readPath(parsed, segments, path);
  return parsed;
}

/** Validate animate entries against the prepared recipe and return a per-frame mapper. */
export function createRetileAnimateMapper(
  recipe: Recipe,
  animate: readonly RetileAnimateEntry[] | undefined,
  seed: string
): ((recipe: Recipe, frameIndex: number, frameCount: number) => Recipe) | undefined {
  if (animate === undefined || animate.length === 0) return undefined;
  const seen = new Set<string>();
  for (const [index, entry] of animate.entries()) {
    assertEntryShape(entry, index);
    const path = entry.path.trim();
    if (seen.has(path)) {
      throw new McpCallerError(`triangle retile_gif: animate path "${path}" is listed more than once`);
    }
    seen.add(path);
    const probes = isValuesEntry(entry) ? entry.values : [entry.from, entry.to];
    for (const probe of probes) applyValue(recipe, path, probe);
  }
  return (current, frameIndex, frameCount) => {
    let next = current;
    for (const entry of animate) {
      const path = entry.path.trim();
      next = applyValue(next, path, valueAt({ ...entry, path }, frameIndex, frameCount, seed));
    }
    return next;
  };
}

export function applyRetileAnimate(
  recipe: Recipe,
  animate: readonly RetileAnimateEntry[],
  frameIndex: number,
  frameCount: number,
  seed: string
): Recipe {
  const mapper = createRetileAnimateMapper(recipe, animate, seed);
  return mapper ? mapper(recipe, frameIndex, frameCount) : recipe;
}
