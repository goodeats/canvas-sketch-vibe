/** Default in-between count between two stored frames when Smooth motion is on (PAT-506). */
export const SMOOTH_MOTION_STEPS = 4;

export type SmoothMotionCompatibility = { ok: true; paths: string[] } | { ok: false; reason: string };

type Json = null | boolean | number | string | Json[] | { [key: string]: Json };

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asJson(value: unknown): Json {
  return value as Json;
}

/** Structural keys that must match; numeric leaves under other keys may differ. */
function structureFingerprint(value: unknown, path = ''): string[] {
  if (Array.isArray(value)) {
    const parts = [`${path}.length=${value.length}`];
    for (let index = 0; index < value.length; index++) {
      parts.push(...structureFingerprint(value[index], path ? `${path}.${index}` : String(index)));
    }
    return parts;
  }
  if (!isPlainObject(value)) {
    if (typeof value === 'number') return [];
    return [`${path}=${JSON.stringify(value)}`];
  }
  const keys = Object.keys(value).sort();
  const parts = [`${path}.{${keys.join(',')}}`];
  for (const key of keys) {
    const childPath = path ? `${path}.${key}` : key;
    const child = value[key];
    // Palette hex lists and string/boolean leaves are structure for Smooth motion.
    if (typeof child === 'number') continue;
    if (Array.isArray(child) && child.every((entry) => typeof entry === 'number')) continue;
    parts.push(...structureFingerprint(child, childPath));
  }
  return parts;
}

function collectNumericLeaves(
  value: unknown,
  path = '',
  out: Map<string, number> = new Map()
): Map<string, number> {
  if (typeof value === 'number' && Number.isFinite(value)) {
    out.set(path, value);
    return out;
  }
  if (Array.isArray(value)) {
    value.forEach((entry, index) => {
      collectNumericLeaves(entry, path ? `${path}.${index}` : String(index), out);
    });
    return out;
  }
  if (isPlainObject(value)) {
    for (const key of Object.keys(value).sort()) {
      collectNumericLeaves(value[key], path ? `${path}.${key}` : key, out);
    }
  }
  return out;
}

function canvasSizeOf(recipe: unknown): { width: number; height: number } | null {
  if (!isPlainObject(recipe) || !isPlainObject(recipe.canvas)) return null;
  const width = recipe.canvas.width;
  const height = recipe.canvas.height;
  if (typeof width !== 'number' || typeof height !== 'number') return null;
  return { width, height };
}

/**
 * Whether two stored frames can use Smooth motion (numeric recipe lerp at a
 * stable seed). Callers hold the from-frame seed during interpolation.
 */
export function smoothMotionCompatibility(
  from: { recipe: unknown; engineVersion: string; seed: string },
  to: { recipe: unknown; engineVersion: string; seed: string }
): SmoothMotionCompatibility {
  if (from.engineVersion !== to.engineVersion) {
    return { ok: false, reason: 'Frames use different engines.' };
  }
  const fromSize = canvasSizeOf(from.recipe);
  const toSize = canvasSizeOf(to.recipe);
  if (!fromSize || !toSize || fromSize.width !== toSize.width || fromSize.height !== toSize.height) {
    return { ok: false, reason: 'Frames use different canvas sizes.' };
  }

  const fromStructure = structureFingerprint(from.recipe).join('\n');
  const toStructure = structureFingerprint(to.recipe).join('\n');
  if (fromStructure !== toStructure) {
    return { ok: false, reason: 'Frames have different design structure.' };
  }

  const fromNumbers = collectNumericLeaves(from.recipe);
  const toNumbers = collectNumericLeaves(to.recipe);
  const paths: string[] = [];
  for (const [path, fromValue] of fromNumbers) {
    const toValue = toNumbers.get(path);
    if (toValue === undefined) {
      return { ok: false, reason: 'Frames have different design structure.' };
    }
    if (fromValue !== toValue) paths.push(path);
  }
  for (const path of toNumbers.keys()) {
    if (!fromNumbers.has(path)) {
      return { ok: false, reason: 'Frames have different design structure.' };
    }
  }

  if (paths.length === 0) {
    if (from.seed !== to.seed) {
      return { ok: false, reason: 'These frames only differ by seed.' };
    }
    return { ok: false, reason: 'These frames share the same recipe.' };
  }

  return { ok: true, paths };
}

function setNumericAtPath(root: Json, path: string, value: number): Json {
  const segments = path.split('.');
  const clone = structuredClone(root);
  let cursor: Json = clone;
  for (let index = 0; index < segments.length - 1; index++) {
    const segment = segments[index]!;
    if (Array.isArray(cursor)) {
      const nextIndex = Number(segment);
      cursor = cursor[nextIndex] as Json;
      continue;
    }
    if (!isPlainObject(cursor)) return clone;
    cursor = asJson(cursor[segment]);
  }
  const last = segments.at(-1);
  if (last === undefined) return clone;
  if (Array.isArray(cursor)) {
    cursor[Number(last)] = value;
    return clone;
  }
  if (isPlainObject(cursor)) {
    cursor[last] = value;
  }
  return clone;
}

/** Deep-clone `from` and lerp finite numeric leaves toward `to` by `t` in [0, 1]. */
export function lerpRecipe(from: unknown, to: unknown, t: number): unknown {
  const clamped = Math.min(1, Math.max(0, t));
  const fromNumbers = collectNumericLeaves(from);
  const toNumbers = collectNumericLeaves(to);
  let next = structuredClone(asJson(from));
  for (const [path, fromValue] of fromNumbers) {
    const toValue = toNumbers.get(path);
    if (toValue === undefined || fromValue === toValue) continue;
    const lerped = fromValue + (toValue - fromValue) * clamped;
    const value = Number.isInteger(fromValue) && Number.isInteger(toValue) ? Math.round(lerped) : lerped;
    next = setNumericAtPath(next, path, value);
  }
  return next;
}

/** Exclusive in-between recipes between `from` and `to` (endpoints not included). */
export function expandSmoothMotionSteps(
  from: unknown,
  to: unknown,
  steps: number = SMOOTH_MOTION_STEPS
): unknown[] {
  const count = Math.max(0, Math.floor(steps));
  if (count === 0) return [];
  const out: unknown[] = [];
  for (let index = 1; index <= count; index++) {
    out.push(lerpRecipe(from, to, index / (count + 1)));
  }
  return out;
}

/** Thread-level Smooth motion gate: every adjacent pair must be compatible. */
export function smoothMotionThreadCompatibility(
  frames: readonly { recipe: unknown; engineVersion: string; seed: string }[]
): SmoothMotionCompatibility {
  if (frames.length < 2) {
    return { ok: false, reason: 'Smooth motion needs at least two frames.' };
  }
  const paths = new Set<string>();
  for (let index = 0; index < frames.length - 1; index++) {
    const result = smoothMotionCompatibility(frames[index]!, frames[index + 1]!);
    if (!result.ok) return result;
    for (const path of result.paths) paths.add(path);
  }
  return { ok: true, paths: [...paths] };
}
