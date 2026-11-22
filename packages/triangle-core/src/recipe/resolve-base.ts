import type { z } from 'zod';
import type { Scene } from '../scene.js';
import { RecipeError } from './parse-recipe.js';

/** Reads the stored scene for a roll. Throw when the roll does not exist; return null when it has none. */
export type BaseSceneLookup = (rollId: string) => Scene | null;

function baseRecipeError(message: string, path: (string | number)[]): RecipeError {
  return new RecipeError(message, [{ code: 'custom', path, message } as z.core.$ZodIssue]);
}

/**
 * Boundary helper for hosted MCP and the web API (PAT-139): turn a recipe's
 * `base: { rollId, lock, ids? }` into the canonical `base: { scene, lock, ids? }`.
 *
 * `generate` and the frozen engines only ever see an inline scene. Recipes without
 * `base.rollId` pass through untouched, so parsing and validation stay unchanged.
 */
export function resolveRecipeBase(recipe: unknown, lookup: BaseSceneLookup): unknown {
  if (typeof recipe !== 'object' || recipe === null || Array.isArray(recipe)) return recipe;
  const record = recipe as Record<string, unknown>;
  const base = record.base;
  if (typeof base !== 'object' || base === null || Array.isArray(base)) return recipe;

  const baseRecord = base as Record<string, unknown>;
  if (baseRecord.rollId === undefined) return recipe;
  if (baseRecord.scene !== undefined) {
    throw baseRecipeError(
      'recipe.base accepts exactly one of "scene" (inline resolved scene) or "rollId" (a stored roll)',
      ['base', 'rollId']
    );
  }
  if (typeof baseRecord.rollId !== 'string' || baseRecord.rollId.trim() === '') {
    throw baseRecipeError('recipe.base.rollId must be a non-empty stored roll id', ['base', 'rollId']);
  }

  const rollId = baseRecord.rollId;
  const scene = lookup(rollId);
  if (scene === null) {
    throw baseRecipeError(
      `roll "${rollId}" has no stored scene (saved before engine 2.2.0); re-roll it on engine 2.2.0 or later, or pass base.scene inline`,
      ['base', 'rollId']
    );
  }

  const { rollId: _rollId, ...rest } = baseRecord;
  return { ...record, base: { ...rest, scene } };
}
