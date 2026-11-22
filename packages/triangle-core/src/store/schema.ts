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

export const rolls = sqliteTable(
  'rolls',
  {
    id: text('id').primaryKey(),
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
    parentRollId: text('parent_roll_id').references((): AnySQLiteColumn => rolls.id, { onDelete: 'restrict' })
  },
  (table) => [
    index('rolls_revision').on(table.revisionId),
    index('rolls_starred').on(table.starred),
    index('rolls_parent_roll_id').on(table.parentRollId)
  ]
);

// Hosted web-app identity (PAT-99). Epic Stack shape: User, Connection, Session.
// Signups are off; the Express gate only inserts the allowlisted GitHub user.

export const users = sqliteTable('users', {
  id: text('id').primaryKey(),
  username: text('username').notNull().unique(),
  name: text('name'),
  email: text('email').unique(),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull()
});

export const connections = sqliteTable(
  'connections',
  {
    id: text('id').primaryKey(),
    providerName: text('provider_name').notNull(),
    providerId: text('provider_id').notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull()
  },
  (table) => [uniqueIndex('connections_provider').on(table.providerName, table.providerId)]
);

export const sessions = sqliteTable(
  'sessions',
  {
    id: text('id').primaryKey(),
    expirationDate: text('expiration_date').notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull()
  },
  (table) => [index('sessions_user').on(table.userId)]
);

// In-flight GitHub OAuth (PAT-110). Cookie holds only the opaque id; PKCE verifier stays here.
export const oauthAttempts = sqliteTable(
  'oauth_attempts',
  {
    id: text('id').primaryKey(),
    state: text('state').notNull().unique(),
    codeVerifier: text('code_verifier').notNull(),
    nextPath: text('next_path').notNull(),
    expirationDate: text('expiration_date').notNull(),
    createdAt: text('created_at').notNull()
  },
  (table) => [index('oauth_attempts_expiration').on(table.expirationDate)]
);
