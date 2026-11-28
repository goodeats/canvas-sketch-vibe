import { assertReleasedEngine, runReleasedEngine } from './engines.js';
import {
  assertFieldsForEngine,
  assertItemBudget,
  assertLayoutForEngine,
  assertPngLimitsForEngine,
  engineAppliesItemBudget,
  type Recipe
} from './recipe/parse-recipe.js';
import type { Scene } from './scene.js';
import { ENGINE_VERSION } from './version.js';

function assertEngineRecipe(recipe: Recipe, engineVersion: string): void {
  if (engineAppliesItemBudget(engineVersion)) assertItemBudget(recipe);
  assertPngLimitsForEngine(recipe, engineVersion);
  assertFieldsForEngine(recipe, engineVersion);
  assertLayoutForEngine(recipe, engineVersion);
}

/**
 * Generate a scene with a retained engine. Omit `engineVersion` to use this build's current engine.
 * A missing version throws; there is no silent upgrade or same-major fallback.
 */
export function generate(recipe: Recipe, seed: string, engineVersion: string = ENGINE_VERSION): Scene {
  assertReleasedEngine(engineVersion);
  assertEngineRecipe(recipe, engineVersion);
  return runReleasedEngine(engineVersion, recipe, seed);
}

/** Re-render path: same dispatcher, with roll id / width / recovery hint on a missing pin. */
export function generatePinned(
  recipe: Recipe,
  seed: string,
  engineVersion: string,
  rerender: { rollId: string; width: number; recoveryHint: string }
): Scene {
  assertReleasedEngine(engineVersion, rerender);
  assertEngineRecipe(recipe, engineVersion);
  return runReleasedEngine(engineVersion, recipe, seed);
}
