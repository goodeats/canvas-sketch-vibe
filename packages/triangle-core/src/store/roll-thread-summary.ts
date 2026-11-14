import { isDeepStrictEqual } from 'node:util';

const DESIGN_KEYS = new Set([
  'template',
  'layout',
  'size',
  'palette',
  'fill',
  'stroke',
  'line',
  'rotate',
  'image'
]);

/** Compact line for a child roll: "new seed", an engine change, and/or a short recipe-field diff. */
export function summarizeRollChange(
  child: { seed: string; engineVersion: string; recipe: unknown },
  parent: { seed: string; engineVersion: string; recipe: unknown } | null
): string | null {
  if (!parent) return null;
  const parts: string[] = [];
  if (child.seed !== parent.seed) parts.push('new seed');
  if (child.engineVersion !== parent.engineVersion) {
    parts.push(`engine ${parent.engineVersion} → ${child.engineVersion}`);
  }
  const fields = recipeFieldDiff(parent.recipe, child.recipe);
  if (fields.length > 0) parts.push(fields.join(', '));
  if (parts.length === 0) return 'same seed';
  return parts.join(' · ');
}

function recipeFieldDiff(before: unknown, after: unknown): string[] {
  if (isDeepStrictEqual(before, after)) return [];
  const labels: string[] = [];
  collectDiff(before, after, [], labels);
  if (labels.length <= 3) return labels;
  return [...labels.slice(0, 3), '…'];
}

function collectDiff(before: unknown, after: unknown, path: string[], labels: string[]): void {
  if (labels.length >= 4) return;
  if (isDeepStrictEqual(before, after)) return;
  const design = path.at(-1);
  if (design && DESIGN_KEYS.has(design) && path.includes('designs')) {
    labels.push(shortLabel(path));
    return;
  }
  if (Array.isArray(before) && Array.isArray(after)) {
    const length = Math.max(before.length, after.length);
    for (let index = 0; index < length; index += 1) {
      collectDiff(before[index], after[index], [...path, String(index)], labels);
      if (labels.length >= 4) return;
    }
    return;
  }
  if (isRecord(before) && isRecord(after)) {
    const keys = [...new Set([...Object.keys(before), ...Object.keys(after)])].sort();
    for (const key of keys) {
      collectDiff(before[key], after[key], [...path, key], labels);
      if (labels.length >= 4) return;
    }
    return;
  }
  labels.push(shortLabel(path));
}

function shortLabel(path: string[]): string {
  const layerIndex = path[0] === 'layers' && path[1] !== undefined ? Number(path[1]) : null;
  const designAt = path.indexOf('designs');
  const design = designAt >= 0 ? path[designAt + 1] : undefined;
  if (design) {
    return layerIndex !== null && layerIndex > 0 ? `layer ${layerIndex + 1} ${design}` : design;
  }
  if (path[0] === 'canvas' && path[1]) return path[1];
  if (path[0] === 'layers' && layerIndex !== null && path.length <= 2) {
    return `layer ${layerIndex + 1}`;
  }
  return path.at(-1) ?? 'recipe';
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
