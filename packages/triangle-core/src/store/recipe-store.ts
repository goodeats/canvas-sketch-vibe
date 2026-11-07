import { randomUUID } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import Database from 'better-sqlite3';
import { and, desc, eq, or, sql } from 'drizzle-orm';
import { type BetterSQLite3Database, drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { assertReleasedEngine } from '../engines.js';
import {
  assertItemBudget,
  engineAppliesItemBudget,
  parseRecipe,
  type Recipe
} from '../recipe/parse-recipe.js';
import { ENGINE_VERSION } from '../version.js';
import { AuthStore } from './auth-store.js';
import * as schema from './schema.js';
import { recipeRevisions, recipes, rolls } from './schema.js';

type StoreDb = BetterSQLite3Database<typeof schema>;

const migrationsFolder = resolve(import.meta.dirname, '..', '..', 'migrations');

export const DEFAULT_DB_PATH = 'data/art.sqlite';

export class StoreError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'StoreError';
  }
}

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

export interface RollRow {
  id: string;
  recipe: string;
  revision: number;
  seed: string;
  engineVersion: string;
  itemCount: number;
  starred: boolean;
  pngWidth: number;
  createdAt: string;
}

const now = () => new Date().toISOString();

function pendingMigrations(path: string): number {
  const journal = JSON.parse(readFileSync(resolve(migrationsFolder, 'meta', '_journal.json'), 'utf8')) as {
    entries: unknown[];
  };
  const db = new Database(path, { readonly: true });
  try {
    const table = db
      .prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = '__drizzle_migrations'")
      .get();
    const applied = table
      ? (db.prepare('SELECT count(*) AS n FROM __drizzle_migrations').get() as { n: number }).n
      : 0;
    return journal.entries.length - applied;
  } finally {
    db.close();
  }
}

/**
 * Opens (creating if needed) the portable SQLite file and applies pending migrations.
 * An existing file is copied to `<file>.bak-<timestamp>` before any migration touches it.
 */
export function openStore(path: string = process.env.ART_DB_PATH ?? DEFAULT_DB_PATH): RecipeStore {
  const file = path === ':memory:' ? path : resolve(path);
  if (file !== ':memory:') {
    if (existsSync(file) && pendingMigrations(file) > 0) {
      copyFileSync(file, `${file}.bak-${now().replace(/[:.]/g, '-')}`);
    }
    mkdirSync(dirname(file), { recursive: true });
  }
  const sqlite = new Database(file);
  sqlite.pragma('foreign_keys = ON');
  // Hosted deploys replicate with Litestream, which briefly holds write locks while it checkpoints.
  sqlite.pragma('busy_timeout = 5000');
  const db = drizzle(sqlite, { schema });
  migrate(db, { migrationsFolder });
  return new RecipeStore(db, sqlite);
}

export class RecipeStore {
  readonly auth: AuthStore;

  constructor(
    private readonly db: BetterSQLite3Database<typeof schema>,
    private readonly sqlite: Database.Database
  ) {
    this.auth = new AuthStore(db);
  }

  close(): void {
    this.sqlite.close();
  }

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
    return this.db.transaction((tx) => {
      const { revision, created } = this.copyRevisionAtEngine(tx, original, options.engineVersion);
      return { original, revision, created };
    });
  }

  /**
   * Save a new roll (and a new revision when the source pin differs) at `engineVersion`.
   * Original revision, roll, seed, pin, and PNG bytes are left unchanged.
   * The new revision (if any), roll insert, and recipes.updatedAt change share one transaction.
   */
  upgradeRoll(input: {
    rollId: string;
    engineVersion: string;
    itemCount: number;
    png: Buffer;
    pngWidth: number;
  }): {
    original: RollRow;
    originalRevision: StoredRevision;
    revision: StoredRevision;
    createdRevision: boolean;
    roll: RollRow;
  } {
    assertReleasedEngine(input.engineVersion);
    const original = this.getRollRow(input.rollId);
    const originalRevision = this.getRevision(original.recipe, original.revision);
    return this.db.transaction((tx) => {
      const { revision, created } = this.copyRevisionAtEngine(tx, originalRevision, input.engineVersion);
      const id = randomUUID();
      tx.insert(rolls)
        .values({
          id,
          revisionId: revision.revisionId,
          seed: original.seed,
          engineVersion: input.engineVersion,
          itemCount: input.itemCount,
          png: input.png,
          pngWidth: input.pngWidth,
          createdAt: now()
        })
        .run();
      return {
        original,
        originalRevision,
        revision,
        createdRevision: created,
        roll: this.getRollRow(id, tx)
      };
    });
  }

  /**
   * Copy `original` onto a retained pin. Same pin or an existing row with identical JSON + pin is a
   * no-op. Never rewrites the original row.
   */
  private copyRevisionAtEngine(
    tx: StoreDb,
    original: StoredRevision,
    engineVersion: string
  ): { revision: StoredRevision; created: boolean } {
    if (original.engineVersion === engineVersion) {
      return { revision: original, created: false };
    }
    if (engineAppliesItemBudget(engineVersion)) assertItemBudget(original.recipe);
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

  listRecipes() {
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

  addRoll(input: {
    revisionId: string;
    seed: string;
    engineVersion: string;
    itemCount: number;
    png: Buffer;
    pngWidth: number;
  }): RollRow {
    const id = randomUUID();
    this.db
      .insert(rolls)
      .values({ id, ...input, createdAt: now() })
      .run();
    return this.getRollRow(id);
  }

  listRolls(options: { recipe?: string; starred?: boolean; limit?: number } = {}): RollRow[] {
    const filters = [
      options.recipe === undefined
        ? undefined
        : or(eq(recipes.name, options.recipe), eq(recipes.id, options.recipe)),
      options.starred === undefined ? undefined : eq(rolls.starred, options.starred)
    ];
    return this.rollQuery()
      .where(and(...filters))
      .orderBy(desc(rolls.createdAt))
      .limit(options.limit ?? 50)
      .all();
  }

  setStarred(rollId: string, starred: boolean): RollRow {
    const result = this.db.update(rolls).set({ starred }).where(eq(rolls.id, rollId)).run();
    if (result.changes === 0) throw new StoreError(`no roll with id "${rollId}"`);
    return this.getRollRow(rollId);
  }

  getRollPng(rollId: string): { roll: RollRow; png: Buffer } {
    const row = this.db.select({ png: rolls.png }).from(rolls).where(eq(rolls.id, rollId)).get();
    if (!row) throw new StoreError(`no roll with id "${rollId}"`);
    return { roll: this.getRollRow(rollId), png: row.png };
  }

  private getRollRow(rollId: string, db: StoreDb = this.db): RollRow {
    const row = this.rollQuery(db).where(eq(rolls.id, rollId)).get();
    if (!row) throw new StoreError(`no roll with id "${rollId}"`);
    return row;
  }

  private rollQuery(db: StoreDb = this.db) {
    return db
      .select({
        id: rolls.id,
        recipe: recipes.name,
        revision: recipeRevisions.revision,
        seed: rolls.seed,
        engineVersion: rolls.engineVersion,
        itemCount: rolls.itemCount,
        starred: rolls.starred,
        pngWidth: rolls.pngWidth,
        createdAt: rolls.createdAt
      })
      .from(rolls)
      .innerJoin(recipeRevisions, eq(rolls.revisionId, recipeRevisions.id))
      .innerJoin(recipes, eq(recipeRevisions.recipeId, recipes.id))
      .$dynamic();
  }

  private toStored(name: string, row: typeof recipeRevisions.$inferSelect): StoredRevision {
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
