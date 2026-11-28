import { randomBytes } from 'node:crypto';
import { desc, eq } from 'drizzle-orm';
import type { BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import type * as schema from './schema.js';
import { recipeRevisions, recipes, rollShares, rolls } from './schema.js';
import { StoreError } from './store-error.js';

type StoreDb = BetterSQLite3Database<typeof schema>;

/** One unlisted public link. The slug is the capability; it names no account. */
export interface RollShareRow {
  slug: string;
  rollId: string;
  includeRecipe: boolean;
  createdAt: string;
  updatedAt: string;
}

/** A share plus the roll fields a page or list needs. `recipeJson` is internal: the service only exposes it when opted in. */
export interface RollShareDetail extends RollShareRow {
  recipe: string;
  revision: number;
  seed: string;
  engineVersion: string;
  itemCount: number;
  pngWidth: number;
  /** Null only if the revision predates the generated canvas columns; fall back to pngWidth. */
  canvasWidth: number | null;
  canvasHeight: number | null;
  rollCreatedAt: string;
  recipeJson: string;
}

const now = () => new Date().toISOString();

/** 128 bits, URL-safe. Guessing a live slug is not practical. */
function newSlug(): string {
  return randomBytes(16).toString('base64url');
}

/** Share links for rolls. Publishing only inserts this row; the roll, seed, and PNG are never rewritten. */
export class ShareStore {
  constructor(private readonly db: StoreDb) {}

  /** Publish or update one roll. Republishing keeps the same slug and only changes the opt-in. */
  publish(rollId: string, includeRecipe: boolean): RollShareDetail {
    this.assertRoll(rollId);
    const existing = this.findForRoll(rollId);
    const timestamp = now();
    if (existing) {
      if (existing.includeRecipe !== includeRecipe) {
        this.db
          .update(rollShares)
          .set({ includeRecipe, updatedAt: timestamp })
          .where(eq(rollShares.slug, existing.slug))
          .run();
      }
      return this.getBySlug(existing.slug) as RollShareDetail;
    }
    const slug = newSlug();
    this.db
      .insert(rollShares)
      .values({ slug, rollId, includeRecipe, createdAt: timestamp, updatedAt: timestamp })
      .run();
    return this.getBySlug(slug) as RollShareDetail;
  }

  /** Remove a roll's link. The roll and its PNG stay. `false` means it was not published. */
  revoke(rollId: string): boolean {
    return this.db.delete(rollShares).where(eq(rollShares.rollId, rollId)).run().changes > 0;
  }

  /** Every live link, newest first. */
  list(): RollShareDetail[] {
    return this.baseQuery().orderBy(desc(rollShares.updatedAt), desc(rollShares.slug)).all();
  }

  findForRoll(rollId: string): RollShareDetail | null {
    return this.baseQuery().where(eq(rollShares.rollId, rollId)).get() ?? null;
  }

  getBySlug(slug: string): RollShareDetail | null {
    return this.baseQuery().where(eq(rollShares.slug, slug)).get() ?? null;
  }

  private assertRoll(rollId: string): void {
    const row = this.db.select({ id: rolls.id }).from(rolls).where(eq(rolls.id, rollId)).get();
    if (!row) throw new StoreError(`no roll with id "${rollId}"`);
  }

  private baseQuery() {
    return this.db
      .select({
        slug: rollShares.slug,
        rollId: rollShares.rollId,
        includeRecipe: rollShares.includeRecipe,
        createdAt: rollShares.createdAt,
        updatedAt: rollShares.updatedAt,
        recipe: recipes.name,
        revision: recipeRevisions.revision,
        seed: rolls.seed,
        engineVersion: rolls.engineVersion,
        itemCount: rolls.itemCount,
        pngWidth: rolls.pngWidth,
        canvasWidth: recipeRevisions.canvasWidth,
        canvasHeight: recipeRevisions.canvasHeight,
        rollCreatedAt: rolls.createdAt,
        recipeJson: recipeRevisions.recipeJson
      })
      .from(rollShares)
      .innerJoin(rolls, eq(rollShares.rollId, rolls.id))
      .innerJoin(recipeRevisions, eq(rolls.revisionId, recipeRevisions.id))
      .innerJoin(recipes, eq(recipeRevisions.recipeId, recipes.id))
      .$dynamic();
  }
}
