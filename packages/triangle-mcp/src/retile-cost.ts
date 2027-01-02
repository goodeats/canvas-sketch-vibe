import { layerItemCount, type Recipe } from '@canvas-sketch-vibe/triangle-core';
import { McpCallerError } from './mcp-caller-error.js';
import type { RetileAnimateEntry } from './retile-animate.js';

/**
 * Hosted retile work units: triangles × frames (×2 when removeBackground runs).
 * Above this, a call is likely to hit MCP client timeouts on the shared CPU VM.
 */
export const RETILE_GIF_MAX_TRIANGLE_FRAMES = 1_000_000;

function isValuesEntry(
  entry: RetileAnimateEntry
): entry is Extract<RetileAnimateEntry, { values: unknown[] }> {
  return 'values' in entry;
}

/** Peak columns for a tessellate layout path across animate probes (else undefined). */
function peakAnimatedColumns(animate: readonly RetileAnimateEntry[] | undefined): Map<string, number> {
  const peaks = new Map<string, number>();
  if (!animate) return peaks;
  for (const entry of animate) {
    const path = entry.path.trim();
    if (!/\.designs\.layout\.columns$/.test(path) && !/\.designs\.layouts\.\d+\.columns$/.test(path)) {
      continue;
    }
    const probes = isValuesEntry(entry) ? entry.values : [entry.from, entry.to];
    let peak = 0;
    for (const probe of probes) {
      if (typeof probe === 'number' && Number.isFinite(probe)) {
        peak = Math.max(peak, Math.round(probe));
      }
    }
    if (peak > 0) peaks.set(path, peak);
  }
  return peaks;
}

function setNestedColumns(recipe: Recipe, path: string, columns: number): void {
  const match = /^layers\.(\d+)\.designs\.layout\.columns$/.exec(path);
  if (!match) return;
  const index = Number(match[1]);
  const layer = recipe.layers[index];
  if (!layer || layer.designs.layout.style !== 'tessellate') return;
  layer.designs.layout = { ...layer.designs.layout, columns };
}

/**
 * Estimate triangle×frame work for a retile call. Uses the peak animated
 * tessellate columns when `animate` steps `layout.columns`.
 */
export function estimateRetileTriangleFrames(input: {
  recipe: Recipe;
  frameCount: number;
  removeBackground?: boolean;
  animate?: readonly RetileAnimateEntry[];
}): number {
  const working = structuredClone(input.recipe);
  for (const [path, columns] of peakAnimatedColumns(input.animate)) {
    setNestedColumns(working, path, columns);
  }
  let items = 0;
  for (const layer of working.layers) {
    items += layerItemCount(working.canvas, layer);
  }
  const bgFactor = input.removeBackground === true ? 2 : 1;
  return items * Math.max(1, input.frameCount) * bgFactor;
}

/** Fail fast with guidance instead of hanging until the MCP client times out. */
export function assertRetileCostBudget(input: {
  recipe: Recipe;
  frameCount: number;
  removeBackground?: boolean;
  animate?: readonly RetileAnimateEntry[];
  maxTriangleFrames?: number;
}): number {
  const max = input.maxTriangleFrames ?? RETILE_GIF_MAX_TRIANGLE_FRAMES;
  const cost = estimateRetileTriangleFrames(input);
  if (cost > max) {
    throw new McpCallerError(
      `triangle retile_gif: estimated work ${cost} triangle-frames exceeds the hosted safe bound of ${max}. Use fewer frames, fewer/finer tessellate columns, fewer layers, or skip removeBackground.`
    );
  }
  return cost;
}
