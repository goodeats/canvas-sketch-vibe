import { randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { and, desc, eq, or, sql } from 'drizzle-orm';
import type { BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import { assertReleasedEngine } from '../engines.js';
import {
  assertFieldsForEngine,
  assertItemBudget,
  assertPngLimitsForEngine,
  engineAppliesItemBudget,
  parseRecipe,
  type Recipe
} from '../recipe/parse-recipe.js';
import { ENGINE_VERSION } from '../version.js';
import type * as schema from './schema.js';
import { recipeRevisions, recipes } from './schema.js';
import { clampListLimit, decodeKeysetCursor, encodeKeysetCursor } from './store-cursors.js';
import { StoreError } from './store-error.js';

type StoreDb = BetterSQLite3Database<typeof schema>;

export interface StoredRevision {
  recipeId: string;
  name: string;
  revisionId: string;
  revision: number;
  /** Exact engine SemVer this revision is pinned to. Distinct from recipe schemaVersion. */
  engineVersion: string;
  /** The JSON exactly as saved; may be an older schemaVersion. */
  json: unknown;
  /** Migrated to the current schema with defaults applied. */
  recipe: Recipe;
}

/** One page of `list_recipes` rows. */
export interface RecipeRow {
  id: string;
  name: string;
  revision: number;
  updatedAt: string;
}

export interface RecipePage {
  recipes: RecipeRow[];
  nextCursor: string | null;
}

export interface RecipeListQuery {
  /** Opaque keyset cursor from a previous page. Invalid values throw StoreError. */
  cursor?: string;
  limit?: number;
}

export const RECIPE_LIST_DEFAULT_LIMIT = 50;
export const RECIPE_LIST_MAX_LIMIT = 200;

export function encodeRecipeCursor(updatedAt: string, id: string): string {
  return encodeKeysetCursor('updatedAt', updatedAt, id);
}

export function decodeRecipeCursor(cursor: string): { updatedAt: string; id: string } {
  const { at, id } = decodeKeysetCursor(cursor, 'updatedAt', 'invalid recipes cursor');
  return { updatedAt: at, id };
}

const now = () => new Date().toISOString();

/**
 * Recipe and revision persistence: save, lookup, list, and pin-upgrade copy-on-write.
 * Roll inserts for upgrade live on the RecipeStore facade so one transaction can span both.
 */
export class RecipeRevisionStore {
  constructor(private readonly db: StoreDb) {}

  /**
   * Validates and saves a recipe under its name. Saving identical JSON returns the latest revision
   * unchanged; anything else appends a new revision. Revisions are never rewritten.
   */
  saveRecipe(
    input: unknown,
    options: { name?: string; engineVersion?: string } = {}
  ): { revision: StoredRevision; created: boolean } {
    const recipe = parseRecipe(input);
    const name = options.name ?? recipe.name;
    if (!name) throw new StoreError('recipe needs a name: set "name" in the JSON or pass one when saving');
    const engineVersion = options.engineVersion ?? ENGINE_VERSION;
    assertReleasedEngine(engineVersion);
    if (engineAppliesItemBudget(engineVersion)) assertItemBudget(recipe);
    assertPngLimitsForEngine(recipe, engineVersion);
    assertFieldsForEngine(recipe, engineVersion);

    return this.db.transaction((tx) => {
      const existing = tx.select().from(recipes).where(eq(recipes.name, name)).get();
      const timestamp = now();
      const recipeId = existing?.id ?? randomUUID();
      if (!existing) {
        tx.insert(recipes).values({ id: recipeId, name, createdAt: timestamp, updatedAt: timestamp }).run();
      }

      const latest = tx
        .select()
        .from(recipeRevisions)
        .where(eq(recipeRevisions.recipeId, recipeId))
        .orderBy(desc(recipeRevisions.revision))
        .get();
      if (latest && isDeepStrictEqual(JSON.parse(latest.recipeJson), input)) {
        return { revision: this.toStored(name, latest), created: false };
      }

      const row = {
        id: randomUUID(),
        recipeId,
        revision: (latest?.revision ?? 0) + 1,
        recipeJson: JSON.stringify(input),
        engineVersion,
        createdAt: timestamp
      };
      tx.insert(recipeRevisions).values(row).run();
      tx.update(recipes).set({ updatedAt: timestamp }).where(eq(recipes.id, recipeId)).run();
      return {
        revision: {
          recipeId,
          name,
          revisionId: row.id,
          revision: row.revision,
          engineVersion,
          json: input,
          recipe
        },
        created: true
      };
    });
  }

  /**
   * Copy a revision's JSON onto a new revision pinned to `engineVersion`.
   * Same pin is a no-op. The original row is never rewritten.
   */
  upgradeRevision(
    ref: string,
    options: { revision?: number; engineVersion: string }
  ): { original: StoredRevision; revision: StoredRevision; created: boolean } {
    assertReleasedEngine(options.engineVersion);
    const original = this.getRevision(ref, options.revision);
    if (engineAppliesItemBudget(options.engineVersion)) assertItemBudget(original.recipe);
    assertPngLimitsForEngine(original.recipe, options.engineVersion);
    assertFieldsForEngine(original.recipe, options.engineVersion);
    return this.db.transaction((tx) => {
      const { revision, created } = this.copyRevisionAtEngine(tx, original, options.engineVersion);
      return { original, revision, created };
    });
  }

  /**
   * Copy `original` onto a retained pin. Same pin or an existing row with identical JSON + pin is a
   * no-op. Never rewrites the original row.
   */
  copyRevisionAtEngine(
    tx: StoreDb,
    original: StoredRevision,
    engineVersion: string
  ): { revision: StoredRevision; created: boolean } {
    if (original.engineVersion === engineVersion) {
      return { revision: original, created: false };
    }
    if (engineAppliesItemBudget(engineVersion)) assertItemBudget(original.recipe);
    assertPngLimitsForEngine(original.recipe, engineVersion);
    assertFieldsForEngine(original.recipe, engineVersion);
    const duplicate = tx
      .select()
      .from(recipeRevisions)
      .where(
        and(eq(recipeRevisions.recipeId, original.recipeId), eq(recipeRevisions.engineVersion, engineVersion))
      )
      .all()
      .find((row) => isDeepStrictEqual(JSON.parse(row.recipeJson), original.json));
    if (duplicate) return { revision: this.toStored(original.name, duplicate), created: false };

    const timestamp = now();
    const latest = tx
      .select()
      .from(recipeRevisions)
      .where(eq(recipeRevisions.recipeId, original.recipeId))
      .orderBy(desc(recipeRevisions.revision))
      .get();
    const row = {
      id: randomUUID(),
      recipeId: original.recipeId,
      revision: (latest?.revision ?? 0) + 1,
      recipeJson: JSON.stringify(original.json),
      engineVersion,
      createdAt: timestamp
    };
    tx.insert(recipeRevisions).values(row).run();
    tx.update(recipes).set({ updatedAt: timestamp }).where(eq(recipes.id, original.recipeId)).run();
    return {
      created: true,
      revision: {
        recipeId: original.recipeId,
        name: original.name,
        revisionId: row.id,
        revision: row.revision,
        engineVersion,
        json: original.json,
        recipe: parseRecipe(original.json)
      }
    };
  }

  /** Looks a recipe up by name or id; latest revision unless one is given. */
  getRevision(ref: string, revision?: number): StoredRevision {
    const recipe = this.db
      .select()
      .from(recipes)
      .where(or(eq(recipes.name, ref), eq(recipes.id, ref)))
      .get();
    if (!recipe) throw new StoreError(`no stored recipe named or with id "${ref}"`);

    const row = this.db
      .select()
      .from(recipeRevisions)
      .where(
        revision === undefined
          ? eq(recipeRevisions.recipeId, recipe.id)
          : and(eq(recipeRevisions.recipeId, recipe.id), eq(recipeRevisions.revision, revision))
      )
      .orderBy(desc(recipeRevisions.revision))
      .get();
    if (!row) throw new StoreError(`recipe "${recipe.name}" has no revision ${revision ?? ''}`.trim());
    return this.toStored(recipe.name, row);
  }

  listRecipes(): RecipeRow[] {
    return this.db
      .select({
        id: recipes.id,
        name: recipes.name,
        revision: sql<number>`max(${recipeRevisions.revision})`,
        updatedAt: recipes.updatedAt
      })
      .from(recipes)
      .innerJoin(recipeRevisions, eq(recipeRevisions.recipeId, recipes.id))
      .groupBy(recipes.id)
      .orderBy(desc(recipes.updatedAt))
      .all();
  }

  /**
   * Stored recipes most recently updated first, one page at a time. The cursor is an
   * opaque keyset (`updated_at`, `id`) so `list_recipes` can page over stdio and HTTP.
   */
  listRecipePage(options: RecipeListQuery = {}): RecipePage {
    const limit = clampListLimit(options.limit, RECIPE_LIST_DEFAULT_LIMIT, RECIPE_LIST_MAX_LIMIT);
    const cursor = options.cursor === undefined ? undefined : decodeRecipeCursor(options.cursor);
    const rows = this.db
      .select({
        id: recipes.id,
        name: recipes.name,
        revision: sql<number>`max(${recipeRevisions.revision})`,
        updatedAt: recipes.updatedAt
      })
      .from(recipes)
      .innerJoin(recipeRevisions, eq(recipeRevisions.recipeId, recipes.id))
      .where(
        cursor === undefined
          ? undefined
          : sql`(${recipes.updatedAt} < ${cursor.updatedAt} or (${recipes.updatedAt} = ${cursor.updatedAt} and ${recipes.id} < ${cursor.id}))`
      )
      .groupBy(recipes.id)
      .orderBy(desc(recipes.updatedAt), desc(recipes.id))
      .limit(limit + 1)
      .all();
    const recipesPage = rows.slice(0, limit);
    const last = recipesPage.at(-1);
    return {
      recipes: recipesPage,
      nextCursor: rows.length > limit && last ? encodeRecipeCursor(last.updatedAt, last.id) : null
    };
  }

  toStored(name: string, row: typeof recipeRevisions.$inferSelect): StoredRevision {
    const json: unknown = JSON.parse(row.recipeJson);
    return {
      recipeId: row.recipeId,
      name,
      revisionId: row.id,
      revision: row.revision,
      engineVersion: row.engineVersion,
      json,
      recipe: parseRecipe(json)
    };
  }
}
