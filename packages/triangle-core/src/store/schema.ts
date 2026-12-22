import { sql } from 'drizzle-orm';
import {
  type AnySQLiteColumn,
  blob,
  index,
  integer,
  sqliteTable,
  text,
  uniqueIndex
} from 'drizzle-orm/sqlite-core';

// Changing anything here needs a migration: `npm run db:generate -w @canvas-sketch-vibe/triangle-core -- --name <kebab-name>`.
// The recipe JSON is the source of truth; columns are metadata or generated from it (plan D4).
// Studio / auth / saved-design / share tables live in `server/persistence/schema.ts` (PAT-245).

export const recipes = sqliteTable('recipes', {
  id: text('id').primaryKey(),
  name: text('name').notNull().unique(),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull()
});

export const recipeRevisions = sqliteTable(
  'recipe_revisions',
  {
    id: text('id').primaryKey(),
    recipeId: text('recipe_id')
      .notNull()
      .references(() => recipes.id),
    revision: integer('revision').notNull(),
    recipeJson: text('recipe_json').notNull(),
    /** Exact engine SemVer this revision is pinned to. Distinct from recipe schemaVersion. `unresolved` after backfill when evidence is absent or conflicting. */
    engineVersion: text('engine_version').notNull(),
    schemaVersion: integer('schema_version').generatedAlwaysAs(
      sql`json_extract(recipe_json, '$.schemaVersion')`,
      {
        mode: 'stored'
      }
    ),
    canvasWidth: integer('canvas_width').generatedAlwaysAs(sql`json_extract(recipe_json, '$.canvas.width')`, {
      mode: 'virtual'
    }),
    canvasHeight: integer('canvas_height').generatedAlwaysAs(
      sql`json_extract(recipe_json, '$.canvas.height')`,
      {
        mode: 'virtual'
      }
    ),
    createdAt: text('created_at').notNull()
  },
  (table) => [uniqueIndex('recipe_revisions_recipe_revision').on(table.recipeId, table.revision)]
);

export type ParamDiff = { path: string; value: unknown; base: unknown }[];
export const batches = sqliteTable(
  'batches',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    notes: text('notes').notNull().default(''),
    baseRecipeId: text('base_recipe_id').references(() => recipes.id),
    baseRevision: integer('base_revision'),
    spec: text('spec_json', { mode: 'json' }).notNull(),
    source: text('source').notNull(),
    agent: text('agent'),
    createdAt: text('created_at').notNull()
  },
  (table) => [index('batches_created_at').on(table.createdAt)]
);

export const rolls = sqliteTable(
  'rolls',
  {
    id: text('id').primaryKey(),
    batchId: text('batch_id').references(() => batches.id),
    paramDiff: text('param_diff_json', { mode: 'json' }).$type<ParamDiff>(),
    triageStatus: text('triage_status', { enum: ['unreviewed', 'kept', 'rejected'] }),
    revisionId: text('revision_id')
      .notNull()
      .references(() => recipeRevisions.id),
    seed: text('seed').notNull(),
    engineVersion: text('engine_version').notNull(),
    itemCount: integer('item_count').notNull(),
    starred: integer('starred', { mode: 'boolean' }).notNull().default(false),
    png: blob('png', { mode: 'buffer' }).notNull(),
    pngWidth: integer('png_width').notNull(),
    /**
     * Resolved scene JSON for this roll (PAT-134). Null on rolls saved before
     * engine 2.2.0 persistence. Used as an inline base for trait locking.
     */
    sceneJson: text('scene_json'),
    createdAt: text('created_at').notNull(),
    /** Parent roll in a thread. Null is a root. Existing rows stay roots. */
    parentRollId: text('parent_roll_id').references((): AnySQLiteColumn => rolls.id, {
      onDelete: 'restrict'
    }),
    /** Human selection/authorship notes for selling and provenance. Entered by hand; not copied identity data. */
    curationNotes: text('curation_notes').notNull().default('')
  },
  (table) => [
    index('rolls_batch_id').on(table.batchId),
    index('rolls_triage_status').on(table.triageStatus),
    index('rolls_revision').on(table.revisionId),
    index('rolls_starred').on(table.starred),
    index('rolls_parent_roll_id').on(table.parentRollId)
  ]
);
