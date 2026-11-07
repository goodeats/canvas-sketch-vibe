import { z } from 'zod';
import { decodePngDataUri } from '../image/png-data-uri.js';
import { CURRENT_SCHEMA_VERSION } from '../version.js';
import { type RecipeV1, recipeV1 } from './schema-v1.js';

export type Recipe = RecipeV1;
export type RecipeLayer = Recipe['layers'][number];
export type RecipeDesigns = RecipeLayer['designs'];
export type FillDesign = RecipeDesigns['fill'];
export type ColorDesign = RecipeDesigns['stroke'];

export class RecipeError extends Error {
  readonly issues: z.core.$ZodIssue[];

  constructor(message: string, issues: z.core.$ZodIssue[] = []) {
    super(message);
    this.name = 'RecipeError';
    this.issues = issues;
  }
}

/** Sum of triangles a recipe will generate. Enforced for engine 1.2.0+ / new art, not at parse time. */
export const ITEM_BUDGET = 200_000;

export function layoutItemCount(layout: RecipeDesigns['layout']): number {
  return layout.style === 'grid' ? layout.rows * layout.columns : layout.count;
}

/** True for 1.2.0 and later. Historical 1.0.0 / 1.1.0 pins keep grids up to 1000×1000. */
export function engineAppliesItemBudget(engineVersion: string): boolean {
  const [major, minor] = engineVersion.split('.').map(Number);
  return (major ?? 0) > 1 || ((major ?? 0) === 1 && (minor ?? 0) >= 2);
}

export function assertItemBudget(recipe: Recipe): void {
  let total = 0;
  for (const [index, layer] of recipe.layers.entries()) {
    total += layoutItemCount(layer.designs.layout);
    if (total > ITEM_BUDGET) {
      const message = `item count across layers exceeds ${ITEM_BUDGET} at layer ${index}`;
      throw new RecipeError(message, [
        { code: 'custom', path: ['layers', index], message } as z.core.$ZodIssue
      ]);
    }
  }
}

/** Migrations from version n to n + 1, applied in order before validating against the current schema. */
const migrations: Record<number, (recipe: Record<string, unknown>) => Record<string, unknown>> = {};

function readSchemaVersion(input: unknown): number {
  if (typeof input !== 'object' || input === null || !('schemaVersion' in input)) {
    throw new RecipeError('recipe is missing "schemaVersion"');
  }
  const version = (input as { schemaVersion: unknown }).schemaVersion;
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
    throw new RecipeError(`"schemaVersion" must be a positive integer, got ${JSON.stringify(version)}`);
  }
  if (version > CURRENT_SCHEMA_VERSION) {
    throw new RecipeError(
      `recipe uses schemaVersion ${version}, but this engine supports up to ${CURRENT_SCHEMA_VERSION}; upgrade the engine`
    );
  }
  return version;
}

/** Boundary parser: accepts a recipe at any supported schemaVersion and returns the current shape with defaults applied. */
export function parseRecipe(input: unknown): Recipe {
  let version = readSchemaVersion(input);
  let current = input as Record<string, unknown>;

  while (version < CURRENT_SCHEMA_VERSION) {
    const migrate = migrations[version];
    if (!migrate) throw new RecipeError(`no migration from schemaVersion ${version}`);
    current = migrate(current);
    version += 1;
  }

  const result = recipeV1.safeParse(current);
  if (!result.success) {
    throw new RecipeError(z.prettifyError(result.error), result.error.issues);
  }

  for (const [index, layer] of result.data.layers.entries()) {
    const uri = layer.designs.image?.source.uri;
    if (uri === undefined) continue;
    try {
      decodePngDataUri(uri);
    } catch (error) {
      const message = (error as Error).message;
      throw new RecipeError(message, [
        {
          code: 'custom',
          path: ['layers', index, 'designs', 'image', 'source', 'uri'],
          message
        } as z.core.$ZodIssue
      ]);
    }
  }

  return result.data;
}
