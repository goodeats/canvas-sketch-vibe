import { sql } from 'drizzle-orm';
import {
  type AnySQLiteColumn,
  blob,
  index,
  integer,
  primaryKey,
  real,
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
    parentRollId: text('parent_roll_id').references((): AnySQLiteColumn => rolls.id, {
      onDelete: 'restrict'
    }),
    /** Human selection/authorship notes for selling and provenance. Entered by hand; not copied identity data. */
    curationNotes: text('curation_notes').notNull().default('')
  },
  (table) => [
    index('rolls_revision').on(table.revisionId),
    index('rolls_starred').on(table.starred),
    index('rolls_parent_roll_id').on(table.parentRollId)
  ]
);

/**
 * Unlisted public link for one roll (PAT-94). The slug is the capability: anyone with it can read
 * the stored PNG. The recipe JSON and seed are exposed on the public page only when `includeRecipe`
 * is true. Revoking deletes the row; the roll is untouched.
 */
export const rollShares = sqliteTable(
  'roll_shares',
  {
    slug: text('slug').primaryKey(),
    rollId: text('roll_id')
      .notNull()
      .references(() => rolls.id, { onDelete: 'cascade' }),
    includeRecipe: integer('include_recipe', { mode: 'boolean' }).notNull().default(false),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull()
  },
  (table) => [uniqueIndex('roll_shares_roll').on(table.rollId)]
);

// Studio selling side (PAT-182). A roll is the artwork; these tables reference rolls.id and never
// copy seed, engine, PNG, or recipe JSON. Collections, offers, and publications are entered by hand.

/** A sellable file derived from one roll: wallpaper pack, print-at-home file. Metadata only. */
export const artworkVariants = sqliteTable(
  'artwork_variants',
  {
    id: text('id').primaryKey(),
    rollId: text('roll_id')
      .notNull()
      .references(() => rolls.id, { onDelete: 'cascade' }),
    label: text('label').notNull().default(''),
    pixelWidth: integer('pixel_width').notNull(),
    pixelHeight: integer('pixel_height').notNull(),
    aspectRatio: text('aspect_ratio').notNull().default(''),
    printSize: text('print_size').notNull().default(''),
    dpi: integer('dpi'),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull()
  },
  (table) => [index('artwork_variants_roll').on(table.rollId)]
);

/** A style series (PAT-183). `tags` are short theme labels; `keywords` are listing SEO phrases. */
export const collections = sqliteTable('collections', {
  id: text('id').primaryKey(),
  name: text('name').notNull().unique(),
  description: text('description').notNull().default(''),
  tags: text('tags', { mode: 'json' }).$type<string[]>().notNull().default(sql`'[]'`),
  keywords: text('keywords', { mode: 'json' }).$type<string[]>().notNull().default(sql`'[]'`),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull()
});

export const collectionRolls = sqliteTable(
  'collection_rolls',
  {
    collectionId: text('collection_id')
      .notNull()
      .references(() => collections.id, { onDelete: 'cascade' }),
    rollId: text('roll_id')
      .notNull()
      .references(() => rolls.id, { onDelete: 'cascade' })
  },
  (table) => [
    primaryKey({ columns: [table.collectionId, table.rollId] }),
    index('collection_rolls_roll').on(table.rollId)
  ]
);

/** A sellable pack built from one or more rolls (PAT-184). */
export const offers = sqliteTable('offers', {
  id: text('id').primaryKey(),
  name: text('name').notNull().unique(),
  description: text('description').notNull().default(''),
  format: text('format', { enum: ['digital', 'physical'] })
    .notNull()
    .default('digital'),
  license: text('license', { enum: ['personal', 'commercial'] })
    .notNull()
    .default('personal'),
  /** Standard size set, e.g. ["5x7", "8x10"]. */
  sizeSet: text('size_set', { mode: 'json' }).$type<string[]>().notNull().default(sql`'[]'`),
  /** Optional compliance marker for physical/print-on-demand listings. */
  complianceStatus: text('compliance_status'),
  /** Base price in integer cents so money never round-trips through a float. */
  basePriceCents: integer('base_price_cents'),
  currency: text('currency').notNull().default('usd'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull()
});

export const offerRolls = sqliteTable(
  'offer_rolls',
  {
    offerId: text('offer_id')
      .notNull()
      .references(() => offers.id, { onDelete: 'cascade' }),
    rollId: text('roll_id')
      .notNull()
      .references(() => rolls.id, { onDelete: 'cascade' })
  },
  (table) => [
    primaryKey({ columns: [table.offerId, table.rollId] }),
    index('offer_rolls_roll').on(table.rollId)
  ]
);

/**
 * One offer or one roll on one channel (PAT-185). A `sale` lists `rollId` or `offerId`; a `promo`
 * points at the offer it advertises through `targetOfferId`. All figures are entered by hand.
 */
export const publications = sqliteTable(
  'publications',
  {
    id: text('id').primaryKey(),
    type: text('type', { enum: ['sale', 'promo'] }).notNull(),
    /** Free text: gumroad, etsy, x, ... */
    channel: text('channel').notNull(),
    url: text('url'),
    status: text('status', { enum: ['draft', 'live', 'paused', 'removed'] })
      .notNull()
      .default('draft'),
    publishedAt: text('published_at'),
    priceCents: integer('price_cents'),
    feesCents: integer('fees_cents'),
    netCents: integer('net_cents'),
    /** Visits/views on the listing or post. */
    visits: integer('visits').notNull().default(0),
    favorites: integer('favorites').notNull().default(0),
    orders: integer('orders').notNull().default(0),
    clicks: integer('clicks').notNull().default(0),
    /** Referral or UTM tag used to attribute traffic. */
    referralTag: text('referral_tag'),
    /** Renewal or expiry date for the listing. ISO date strings. */
    renewsAt: text('renews_at'),
    notes: text('notes'),
    rollId: text('roll_id').references(() => rolls.id, { onDelete: 'cascade' }),
    offerId: text('offer_id').references(() => offers.id, { onDelete: 'cascade' }),
    /** For `promo`, the offer the post sends traffic to. */
    targetOfferId: text('target_offer_id').references(() => offers.id, { onDelete: 'set null' }),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull()
  },
  (table) => [
    index('publications_roll').on(table.rollId),
    index('publications_offer').on(table.offerId),
    index('publications_target_offer').on(table.targetOfferId),
    index('publications_channel').on(table.channel)
  ]
);

/**
 * A selling test of one offer across creative angles (PAT-228). Metric values and pass/fail stay
 * manual; deleting a campaign never deletes the offer, rolls, or publications.
 */
export const campaigns = sqliteTable(
  'campaigns',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull().unique(),
    hypothesis: text('hypothesis').notNull(),
    offerId: text('offer_id')
      .notNull()
      .references(() => offers.id, { onDelete: 'cascade' }),
    /** Shared metric label for comparing variants, e.g. clicks, orders, visits. */
    metricLabel: text('metric_label').notNull(),
    startDate: text('start_date'),
    endDate: text('end_date'),
    status: text('status', { enum: ['draft', 'active', 'completed'] })
      .notNull()
      .default('draft'),
    /** Hand-picked winning variant id. Soft reference; validated in the store. */
    winnerVariantId: text('winner_variant_id'),
    notes: text('notes'),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull()
  },
  (table) => [index('campaigns_offer').on(table.offerId), index('campaigns_status').on(table.status)]
);

/**
 * One creative angle / packaging of a campaign's offer (PAT-228). Optional featured roll must
 * already sit on that offer. Landing slug is stored for PAT-231; no public route here.
 */
export const campaignVariants = sqliteTable(
  'campaign_variants',
  {
    id: text('id').primaryKey(),
    campaignId: text('campaign_id')
      .notNull()
      .references(() => campaigns.id, { onDelete: 'cascade' }),
    angleName: text('angle_name').notNull(),
    channel: text('channel'),
    positioning: text('positioning'),
    headline: text('headline'),
    body: text('body'),
    ctaLabel: text('cta_label'),
    cropMockupNotes: text('crop_mockup_notes'),
    featuredRollId: text('featured_roll_id').references(() => rolls.id, { onDelete: 'set null' }),
    artworkVariantId: text('artwork_variant_id').references(() => artworkVariants.id, {
      onDelete: 'set null'
    }),
    startDate: text('start_date'),
    endDate: text('end_date'),
    /** Manual metric value only in v1; empty is allowed. */
    metricValue: real('metric_value'),
    result: text('result', { enum: ['pending', 'pass', 'fail'] })
      .notNull()
      .default('pending'),
    /** Human-readable unique slug for the public landing at `/o/:slug` (PAT-231). */
    landingSlug: text('landing_slug'),
    /** When true and the campaign is active/completed, `/o/:slug` is publicly visible. */
    landingPublished: integer('landing_published', { mode: 'boolean' }).notNull().default(false),
    storefrontUrl: text('storefront_url'),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull()
  },
  (table) => [
    index('campaign_variants_campaign').on(table.campaignId),
    index('campaign_variants_featured_roll').on(table.featuredRollId),
    uniqueIndex('campaign_variants_landing_slug').on(table.landingSlug)
  ]
);

/**
 * Many-to-many link from a creative variant to existing publications (PAT-228). Cascades on both
 * sides so deleting a campaign or publication only drops the join row.
 */
export const campaignVariantPublications = sqliteTable(
  'campaign_variant_publications',
  {
    variantId: text('variant_id')
      .notNull()
      .references(() => campaignVariants.id, { onDelete: 'cascade' }),
    publicationId: text('publication_id')
      .notNull()
      .references(() => publications.id, { onDelete: 'cascade' })
  },
  (table) => [
    primaryKey({ columns: [table.variantId, table.publicationId] }),
    index('campaign_variant_publications_publication').on(table.publicationId)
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

/**
 * Named saved designs (PAT-212). v1 stores palettes only (`kind: "palette"`); later kinds
 * (`design-group`, `layer`, `layer-group`) share this table. The recipe schema stays unchanged:
 * live links live in `saved_design_links`, and each linked layer still snapshots hex colors into
 * `designs.palette` so rolls never rewrite.
 */
export const savedDesigns = sqliteTable(
  'saved_designs',
  {
    id: text('id').primaryKey(),
    /** Discriminator for the typed library. v1 only writes `palette`. */
    kind: text('kind', { enum: ['palette'] }).notNull(),
    name: text('name').notNull(),
    /** Kind-specific JSON. For `palette`: `{ "colors": ["#rrggbb", ...] }`. */
    body: text('body', { mode: 'json' }).$type<Record<string, unknown>>().notNull(),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull()
  },
  (table) => [uniqueIndex('saved_designs_kind_name').on(table.kind, table.name)]
);

/**
 * Live link from a stored recipe layer to a saved design (PAT-212). Outside the recipe schema so
 * no engine bump is needed. One link per layer; deleting the design or recipe cascades.
 */
export const savedDesignLinks = sqliteTable(
  'saved_design_links',
  {
    savedDesignId: text('saved_design_id')
      .notNull()
      .references(() => savedDesigns.id, { onDelete: 'cascade' }),
    recipeId: text('recipe_id')
      .notNull()
      .references(() => recipes.id, { onDelete: 'cascade' }),
    layerIndex: integer('layer_index').notNull()
  },
  (table) => [
    primaryKey({ columns: [table.recipeId, table.layerIndex] }),
    index('saved_design_links_design').on(table.savedDesignId)
  ]
);
