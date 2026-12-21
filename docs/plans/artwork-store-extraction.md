# Artwork store extraction plan (PAT-345)

Status: planning only. No code moves, no schema changes, no migrations in this ticket.

`server/persistence/artwork-store.ts` is the last single class holding several Studio selling
domains (1,707 lines in this snapshot). PAT-334 is the first extraction — publication persistence
behind the existing store API. This plan maps what remains and recommends **one** next boundary:
**collections**, as a `CollectionStore` behind the existing `store.artwork.*` API.

## Evidence from PAT-334

PAT-334 established the seam this plan reuses:

- Extract one domain's persistence into its own module under `server/persistence/`.
- Keep the existing store API working (`store.artwork.listPublications`, `getPublication`,
  `createPublication`, `updatePublication`, `deletePublication`, `incrementPublicationClicks`)
  so services, routes, and tests do not churn.
- Keep the domain's regression suite as the proof: `server/persistence/publication-store.test.ts`
  already exercises CRUD, promo/target validation, click preservation/correction, and missing ids.
- Do not change tables or migrations. `publications` still references offers and rolls, so the
  extracted store still reads shared roll/offer helpers; publication extraction does not by itself
  split those reads.

That pattern is the acceptance bar for the next boundary: one module, existing API and callers
unchanged, existing tests green, no schema change.

## Remaining responsibilities in `ArtworkStore`

Line numbers are from `server/persistence/artwork-store.ts` at the start of this planning ticket.

| Domain | Tables written | Public methods | Outgoing cross-domain reads | Regression tests |
| ------ | -------------- | -------------- | --------------------------- | ---------------- |
| Artworks, variants, curation notes | `rolls` (`curation_notes` only), `artwork_variants` | `listArtworks`, `getArtwork`, `saveCurationNotes`, `addVariant`, `deleteVariant` (lines 405–543) | `getArtwork` fans out to collections, offers, publications, and incoming campaigns; provenance joins `recipe_revisions` | `artwork-store.test.ts` |
| Collections | `collections`, `collection_rolls` | `listCollections`, `getCollection`, `createCollection`, `updateCollection`, `deleteCollection`, `addRollToCollection`, `removeRollFromCollection` (lines 546–660) | Roll existence (`rolls`) and artwork detail projection (`rolls` + `recipe_revisions` + `recipes`); no offers, publications, or campaigns | `collection-store.test.ts`, `dashboard-metrics-store.test.ts`, `artwork-store.test.ts` (`getArtwork.collections`) |
| Offers | `offers`, `offer_rolls` | `listOffers`, `getOffer`, `createOffer`, `updateOffer`, `deleteOffer`, `addRollToOffer`, `removeRollFromOffer` (lines 663–787) | `getOffer` reads publications and campaigns; validation reads rolls/offers; `listOfferArtworks` joins rolls/revisions/recipes | `offer-store.test.ts`, `publication-store.test.ts`, `campaign-store.test.ts`, `dashboard-metrics-store.test.ts` |
| Publications (PAT-334) | `publications` | `listPublications`, `getPublication`, `createPublication`, `updatePublication`, `deletePublication`, `incrementPublicationClicks` (lines 790–895, 1070–1079) | Labels read offers/rolls; `getPublication` reads incoming campaigns; link validation reads offers/rolls | `publication-store.test.ts`, `go-routes.test.ts`, `publication-service.test.ts` |
| Campaigns + variants | `campaigns`, `campaign_variants`, `campaign_variant_publications` | `listCampaigns`, `getCampaign`, `createCampaign`, `updateCampaign`, `deleteCampaign`, `createCampaignVariant`, `updateCampaignVariant`, `deleteCampaignVariant`, `linkCampaignPublication`, `unlinkCampaignPublication`, `setCampaignWinner` (lines 898–1219) | Offer existence/name/artworks, roll/artwork-variant membership, publication existence, incoming links embedded in artwork/offer/publication detail | `campaign-store.test.ts` |
| Landing reads | none | `getLandingBySlug` (lines 992–1067) | Joins `campaign_variants` + `campaigns` + `offers` + `rolls` + `recipe_revisions` + `publications` | covered through `landing-service` / `e2e/landings.spec.ts`; no store test file of its own |
| Dashboard reads | none | `getDashboardMetricsSource` (lines 1226–1262) | Calls `listPublications`, reads offers + `offer_rolls`, calls `listCollections`, reads `collection_rolls` | `dashboard-metrics-store.test.ts` |
| Shared helpers | — | private | `baseQuery` (rolls/revisions/recipes), `variantRows`, `listOfferArtworks`, `offerName`, `publicationSubjectLabel`, `assertRoll`, `assertOffer` / `assertOfferNameFree`, `assertCollection` / `assertNameFree`, `assertPublication`, campaign assertions, incoming-campaign queries | exercised indirectly by all of the above |

## Recommendation: collections next

Extract `CollectionStore` into `server/persistence/collection-store.ts`, exposed as
`AppStore.collections`, while `ArtworkStore` keeps its existing collection method signatures as
thin delegates. Callers keep calling `store.artwork.listCollections()` etc., exactly as PAT-334
kept publication callers on the existing API.

Why collections:

- **Smallest remaining boundary.** Two tables, seven public methods, no publication or campaign
  dependency. It is roughly the size of the publication extraction and touches no shared
  offer/campaign validation.
- **Already isolated by tests.** `collection-store.test.ts` covers the full domain, including the
  cross-view assertion that `getArtwork(...).collections` reflects membership changes.
- **No new cross-store write.** Collection writes never touch `rolls`, offers, publications, or
  campaigns. Deleting a collection relies on the existing `collection_rolls` FK cascade.
- **Leaves the coupled domains for later.** Offers, campaigns, landings, and dashboard reads still
  share publication/offer lookups; splitting them now would drag PAT-334's boundary and the
  landing fan-out into the same ticket.

### What stays put

- **Offers:** `getOffer` embeds publications (PAT-334) and campaigns; offers are validated from
  publications, campaigns, and campaign variants; `getArtwork`, landing reads, and dashboard reads
  all use offer names/membership. Do not extract next.
- **Campaigns:** largest write surface and the landing read spans six tables; incoming campaign
  links are rendered on artwork, offer, and publication detail. Defer until offers are settled.
- **Landings:** one read-only query used by `landing-service`; do not create a `LandingStore`.
  Keep it with campaign reads until a public read-model boundary is justified.
- **Dashboard reads:** a read-only composition over publications, offers, and collections. Keep
  `getDashboardMetricsSource` as the existing composition point and have it call the extracted
  publication/collection stores; no write ownership and no transaction.
- **Artwork detail fan-out:** `getArtwork` stays in `ArtworkStore`, calling read methods on the
  extracted stores for incoming collections/offers/publications/campaigns. It must not duplicate
  collection SQL once `CollectionStore` owns it.

## Transaction ownership

Today `ArtworkStore` uses **no** `db.transaction`; every write is one or more synchronous
better-sqlite3 `.run()` statements, with FK cascades handling delete cleanup. That is the baseline,
not a pattern to expand blindly during extraction.

Rules for extracted stores:

1. **One owner per table.** `CollectionStore` owns all writes and reads for `collections` and
   `collection_rolls`. Other stores read collections only through `CollectionStore` methods (for
   example `ArtworkStore.getArtwork` calls a `listForRoll(rollId)` read; dashboard calls the
   collection summary/membership read). No other store runs SQL against collection tables.
2. **Store-owned transactions stay inside the owning store.** Any multi-statement mutation in
   `CollectionStore` (`addRollToCollection` / `removeRollFromCollection` check-then-write, and
   `deleteCollection` if it ever stops relying on FK cascade) runs in `this.db.transaction(...)`
   inside that store. Single-statement create/update remain plain `.run()`.
3. **No nested or cross-domain transactions.** A transaction must not span two stores. If a future
   operation needs atomic writes across domains (for example offer + join rows + campaign links),
   `AppStore` (or a service-level unit of work using the shared `StoreDb`) owns that transaction;
   child stores expose methods that accept an optional transaction handle before they open their
   own. Collection extraction needs no cross-domain transaction.
4. **Read fan-out is not transactional.** `getArtwork` and `getDashboardMetricsSource` compose
   synchronous reads across stores with no transaction; they must not call write helpers.
5. **Roll existence is a shared read, not a collection write.** `assertRoll` only reads
   `rolls`; `CollectionStore` may use a shared roll-existence helper (or `RecipeStore`-backed
   lookup) and must never write `rolls`.

Transaction note for the extraction ticket: keep the current single-statement behavior unless the
moved method already has multiple writes that can fail between statements; wrapping
`addRollToCollection` / `removeRollFromCollection` in one transaction is safe and local.

## Shared queries

Collection extraction needs three read paths; keep them narrow and owned:

| Query | Used by | Owner after extraction |
| ----- | ------- | ---------------------- |
| Collection list + artwork counts (`collections` left join/group `collection_rolls`) | `listCollections`, dashboard source | `CollectionStore` |
| Collection detail artworks: `collection_rolls` joined to `rolls` + `recipe_revisions` + `recipes` (name, revision, seed, engine, sizes, createdAt) | `getCollection` | `CollectionStore` (read-only; same roll projection shape as artwork/offer rows) |
| Incoming collections for one roll: `collections` joined via `collection_rolls` ordered by name | `ArtworkStore.getArtwork` | `CollectionStore.listForRoll(rollId)` |
| Dashboard membership: collection id/name + roll ids from `collection_rolls` | `getDashboardMetricsSource` | `CollectionStore` read method, composed by `ArtworkStore` |
| Roll existence check | `add/removeRollToCollection`, artwork variants, offers, publications, campaigns | shared read helper (for example `server/persistence/roll-queries.ts`) or injected roll lookup; do not duplicate `assertRoll` in every new store |

Do not extract a general query framework in this step. The only shared helper worth introducing
with collections is roll existence; the duplicated `rolls` + `recipe_revisions` + `recipes`
projection can be consolidated later when offers/campaigns move. No new tables, indexes, or
migrations.

## Public callers

Keep all existing callers unchanged during the collection extraction:

- **Store API:** `store.artwork.listCollections`, `getCollection`, `createCollection`,
  `updateCollection`, `deleteCollection`, `addRollToCollection`, `removeRollFromCollection`
  delegate to `store.collections`. `getArtwork` and `getDashboardMetricsSource` read through the
  collection store internally.
- **Service:** `server/services/collection-service.ts` (`createCollections`) calls the seven
  methods; `server/services/publication-service.ts` calls `dashboardMetrics()` →
  `getDashboardMetricsSource`; `server/services/artwork-service.ts` calls `getArtwork`.
- **Routes:** `src/routes/collections._index.tsx`, `src/routes/collections.$collectionId.tsx`,
  `src/routes/artworks.$artworkId.tsx`, `src/routes/_index.tsx` (home collection count), and the
  dashboard route via `dashboardMetrics`. `server/load-context.ts` wires `collections`.
- **Tests/seed helpers:** `collection-store.test.ts`, `dashboard-metrics-store.test.ts`,
  `artwork-store.test.ts`, `offer-store.test.ts`, `publication-store.test.ts`,
  `campaign-store.test.ts`, `server/services/publication-service.test.ts` (uses collection-free
  seed, but keeps the shared `openAppStore` path exercised).
- **E2E:** `e2e/collections.spec.ts` (create/edit/delete, assign from both artwork and collection
  sides, phone layout), `e2e/dashboard.spec.ts`, `e2e/artworks.spec.ts`.

No route, service, shared type, or validation parser changes are needed for this boundary.

## Regression tests

Existing tests are the contract; they must pass unchanged:

1. `server/persistence/collection-store.test.ts`
   - CRUD with tags/keywords, name uniqueness, rename preserving memberships, delete keeps the
     roll PNG.
   - Many-to-many assignment, duplicate assignment harmless, remove by id from either view,
     `getArtwork(...).collections` ordering/removal.
   - Missing collection and missing roll errors, empty incoming collections.
2. `server/persistence/dashboard-metrics-store.test.ts`
   - Dashboard source keeps publication rows, offer names/roll membership, and collection
     `{ id, name, rollIds }`; empty store returns empty publications and collections.
3. `server/persistence/artwork-store.test.ts`
   - `getArtwork` still returns the detail shape (including `collections`) and roll provenance,
     notes, and variants are untouched.
4. `server/persistence/offer-store.test.ts`, `publication-store.test.ts`,
   `campaign-store.test.ts`
   - Must stay green unchanged; they assert shared store behavior around offers, publications,
     and campaigns that still live in `ArtworkStore`.
   - `server/routes/go-routes.test.ts` and `server/services/publication-service.test.ts` cover
     the publication and dashboard service path after the dashboard composition reads collections.
5. `e2e/collections.spec.ts` (when exercising the real route) proves `/collections`,
   `/collections/:id`, and `/artworks/:id` still work after the persistence split.
6. `npm run verify` (structure, lint, typecheck, unit, core, MCP) and, if routes were touched,
   `npm run build`. Confirm the diff has no changes under `server/persistence/schema.ts` or
   `packages/triangle-core/migrations/`.

Regression failure to watch: moving collections must not leave a second copy of collection SQL
in `ArtworkStore.getArtwork` or `getDashboardMetricsSource` (drift when `collection_rolls` changes),
and must not change `store.artwork.*` signatures used by services/tests.

## Implementation checklist for the next ticket

1. Add `server/persistence/collection-store.ts` with the collection types, seven methods, and
   `assertCollection` / `assertNameFree`; use a shared roll-existence read rather than writing
   `rolls`.
2. Construct `CollectionStore` in `AppStore` (`store.collections`), inject it into `ArtworkStore`,
   and keep the seven existing `ArtworkStore` methods as delegates. Move type exports in
   `server/persistence/index.ts` to the new module (same public names).
3. Update `ArtworkStore.getArtwork` and `getDashboardMetricsSource` to read through
   `CollectionStore`; remove collection SQL/helpers from `ArtworkStore`.
4. Run `npm run verify`; run `e2e/collections.spec.ts` if any route/service file changed. Update
   docs only if the public store surface or glossary names change.
5. Stop there. Do not move offers, campaigns, landings, or dashboard reads in the same ticket.
