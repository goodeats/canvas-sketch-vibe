import { recipeRevisions, recipes, rolls } from '@canvas-sketch-vibe/triangle-core/store';
import type { BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import * as appSchema from './schema.js';

/** Combined Drizzle schema for the shared `art.sqlite` file (recipe/roll + hosted app tables). */
export const fullSchema = {
  recipes,
  recipeRevisions,
  rolls,
  ...appSchema
};

export type FullSchema = typeof fullSchema;
export type StoreDb = BetterSQLite3Database<FullSchema>;
