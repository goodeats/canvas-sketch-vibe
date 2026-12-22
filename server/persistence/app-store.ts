import { DEFAULT_DB_PATH, openMigratedSqlite, RecipeStore } from '@canvas-sketch-vibe/triangle-core/store';
import type Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { ArtworkStore } from './artwork-store.js';
import { AuthStore } from './auth-store.js';
import { PublicationStore } from './publication-store.js';
import { SavedDesignStore } from './saved-design-store.js';
import { ShareStore } from './share-store.js';
import { fullSchema, type StoreDb } from './store-db.js';

type RecipeSchemaDb = ConstructorParameters<typeof RecipeStore>[0];

/**
 * Hosted-app store: recipe/roll APIs from triangle-core plus Studio, auth, share, and
 * saved-design persistence (PAT-245). Same SQLite file as `openStore()`.
 */
export class AppStore extends RecipeStore {
  readonly auth: AuthStore;
  readonly artwork: ArtworkStore;
  readonly publications: PublicationStore;
  readonly shares: ShareStore;
  readonly savedDesigns: SavedDesignStore;

  readonly backup: Database.Database['backup'];

  constructor(db: StoreDb, sqlite: Database.Database) {
    // Full schema is a superset of the recipe/roll tables RecipeStore queries.
    super(db as unknown as RecipeSchemaDb, sqlite);
    this.backup = sqlite.backup.bind(sqlite);
    this.auth = new AuthStore(db);
    this.publications = new PublicationStore(db);
    this.artwork = new ArtworkStore(db, this.publications);
    this.shares = new ShareStore(db);
    this.savedDesigns = new SavedDesignStore(db, this);
  }
}

/**
 * Opens the shared SQLite file (migrations applied by triangle-core) and attaches
 * hosted app stores. Prefer this over `openStore()` in server, MCP, and CLI palette paths.
 */
export function openAppStore(path: string = process.env.ART_DB_PATH ?? DEFAULT_DB_PATH): AppStore {
  const sqlite = openMigratedSqlite(path);
  const db = drizzle(sqlite, { schema: fullSchema });
  return new AppStore(db, sqlite);
}
