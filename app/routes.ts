import { index, layout, prefix, type RouteConfig, route } from '@react-router/dev/routes';

const pages = '../src/routes';

export default [
  // Signed-out, unlisted share links. The auth gate lets GET/HEAD through for this prefix only.
  route('s/:slug/image.png', `${pages}/s.$slug.image.png.ts`),
  route('s/:slug', `${pages}/s.$slug.tsx`),
  // Public offer-angle landings (PAT-231). Outside `_app`; auth gate allows GET/HEAD under `/o`.
  route('o/:slug/image.png', `${pages}/o.$slug.image.png.ts`),
  route('o', `${pages}/o._index.tsx`),
  route('o/:slug', `${pages}/o.$slug.tsx`),
  layout(`${pages}/_auth.tsx`, { id: 'auth' }, [
    route('login', `${pages}/login.tsx`),
    route('auth/github', `${pages}/auth.github.tsx`),
    route('auth/github/callback', `${pages}/auth.github.callback.tsx`),
    route('auth/staging-test-login', `${pages}/auth.staging-test-login.tsx`),
    route('logout', `${pages}/logout.tsx`),
    route('logout-everywhere', `${pages}/logout-everywhere.tsx`)
  ]),
  layout(`${pages}/_app.tsx`, { id: 'app' }, [
    index(`${pages}/_index.tsx`),
    route('settings/mcp', `${pages}/settings.mcp.tsx`),
    route('lab', `${pages}/lab.tsx`),
    route('docs', `${pages}/docs.tsx`),
    route('docs/getting-started', `${pages}/docs.getting-started.tsx`),
    route('docs/glossary', `${pages}/docs.glossary.tsx`),
    route('docs/lab', `${pages}/docs.lab.tsx`),
    route('docs/lab/engines', `${pages}/docs.lab.engines.tsx`),
    route('docs/lab/images', `${pages}/docs.lab.images.tsx`),
    route('docs/lab/tone', `${pages}/docs.lab.tone.tsx`),
    route('docs/lab/placement', `${pages}/docs.lab.placement.tsx`),
    route('docs/lab/fields', `${pages}/docs.lab.fields.tsx`),
    route('docs/rolls', `${pages}/docs.rolls.tsx`),
    route('docs/recipes', `${pages}/docs.recipes.tsx`),
    route('docs/presets', `${pages}/docs.presets.tsx`),
    route('docs/mcp', `${pages}/docs.mcp.tsx`),
    route('docs/sketch-editor', `${pages}/docs.sketch-editor.tsx`),
    route('docs/tech-stack', `${pages}/docs.tech-stack.tsx`),
    route('docs/releases', `${pages}/docs.releases.tsx`),
    route('guides', `${pages}/guides.tsx`),
    route('guides/first-image', `${pages}/guides.first-image.tsx`),
    route('guides/connect-mcp', `${pages}/guides.connect-mcp.tsx`),
    route('guides/export-and-print', `${pages}/guides.export-and-print.tsx`),
    route('dashboard', `${pages}/dashboard.tsx`),
    route('batches', `${pages}/batches._index.tsx`),
    route('batches/:batchId', `${pages}/batches.$batchId.tsx`),
    route('shares', `${pages}/shares.tsx`),
    ...prefix('rolls', [
      layout(`${pages}/rolls.tsx`, [
        index(`${pages}/rolls._index.tsx`),
        // Static path before :rollId so "starred" is never read as a roll id.
        route('starred', `${pages}/rolls.starred.tsx`),
        route(':rollId', `${pages}/rolls.$rollId.tsx`)
      ])
    ]),
    ...prefix('artworks', [
      index(`${pages}/artworks._index.tsx`),
      route(':artworkId', `${pages}/artworks.$artworkId.tsx`)
    ]),
    ...prefix('collections', [
      index(`${pages}/collections._index.tsx`),
      route(':collectionId', `${pages}/collections.$collectionId.tsx`)
    ]),
    ...prefix('offers', [
      index(`${pages}/offers._index.tsx`),
      route(':offerId', `${pages}/offers.$offerId.tsx`)
    ]),
    ...prefix('posting-log', [
      index(`${pages}/posting-log._index.tsx`),
      route(':publicationId', `${pages}/posting-log.$publicationId.tsx`)
    ]),
    // Old Posting log addresses. Loader-only redirects.
    ...prefix('publications', [
      index(`${pages}/publications._index.tsx`),
      route(':publicationId', `${pages}/publications.$publicationId.tsx`)
    ]),
    ...prefix('campaigns', [
      index(`${pages}/campaigns._index.tsx`),
      route(':campaignId', `${pages}/campaigns.$campaignId.tsx`)
    ]),
    ...prefix('saved-designs', [
      index(`${pages}/saved-designs._index.tsx`),
      route(':id', `${pages}/saved-designs.$id.tsx`)
    ]),
    ...prefix('api', [
      route('backup/art.sqlite', `${pages}/api.backup.art.sqlite.ts`),
      route('recipes', `${pages}/api.recipes.ts`),
      route('rolls', `${pages}/api.rolls.ts`),
      route('batches', `${pages}/api.batches.ts`),
      route('batches/:batchId', `${pages}/api.batches.$batchId.ts`),
      route('batches/:batchId/rolls', `${pages}/api.batches.$batchId.rolls.ts`),
      route('batches/:batchId/triage', `${pages}/api.batches.$batchId.triage.ts`),
      route('rolls/:rollId/triage', `${pages}/api.rolls.$rollId.triage.ts`),
      route('rolls/:rollId.thumb.webp', `${pages}/api.rolls.$rollId.thumb.webp.ts`),
      route('rolls/:rollId/star', `${pages}/api.rolls.$rollId.star.ts`),
      route('rolls/:rollId/share', `${pages}/api.rolls.$rollId.share.ts`),
      route('rolls/:rollId/thread', `${pages}/api.rolls.$rollId.thread.ts`),
      route('rolls/:rollId/reroll', `${pages}/api.rolls.$rollId.reroll.ts`),
      route('rolls/:rollId.png', `${pages}/api.rolls.$rollId.png.ts`),
      route('rolls/:rollId.svg', `${pages}/api.rolls.$rollId.svg.ts`),
      route('rolls/:rollId.webp', `${pages}/api.rolls.$rollId.webp.ts`),
      route('rolls/:rollId.jpg', `${pages}/api.rolls.$rollId.jpg.ts`),
      route('rolls/:rollId.json', `${pages}/api.rolls.$rollId.json.ts`),
      route('rolls/:rollId', `${pages}/api.rolls.$rollId.ts`),
      route('lab/export', `${pages}/api.lab.export.ts`),
      route('lab/normalize-image', `${pages}/api.lab.normalize-image.ts`),
      route('saved-designs', `${pages}/api.saved-designs.ts`),
      route('saved-designs/:id/apply', `${pages}/api.saved-designs.$id.apply.ts`),
      route('saved-designs/:id', `${pages}/api.saved-designs.$id.ts`),
      // Generation (PAT-108). Static `library/assets/:filename` before `library/:id`.
      route('generation/models', `${pages}/api.generation.models.ts`),
      route('generation/credits', `${pages}/api.generation.credits.ts`),
      route('generation/library', `${pages}/api.generation.library.ts`),
      route('generation/library/assets/:filename', `${pages}/api.generation.library.assets.$filename.ts`),
      route('generation/library/:id', `${pages}/api.generation.library.$id.ts`),
      route('generation/images', `${pages}/api.generation.images.ts`),
      // Sketches (PAT-108 final). More specific asset/from-library paths before `:id`.
      route('sketches', `${pages}/api.sketches.ts`),
      route('sketches/:id/duplicate', `${pages}/api.sketches.$id.duplicate.ts`),
      route('sketches/:id/rename', `${pages}/api.sketches.$id.rename.ts`),
      route(
        'sketches/:id/assets/from-library/:libraryId',
        `${pages}/api.sketches.$id.assets.from-library.$libraryId.ts`
      ),
      route('sketches/:id/assets/:filename', `${pages}/api.sketches.$id.assets.$filename.ts`),
      route('sketches/:id/assets', `${pages}/api.sketches.$id.assets.ts`),
      route('sketches/:id', `${pages}/api.sketches.$id.ts`)
    ]),
    route('new', `${pages}/new.tsx`),
    route('sketches/:sketchId', `${pages}/sketches.$sketchId.tsx`),
    ...prefix('prompts', [
      index(`${pages}/prompts._index.tsx`),
      route(':promptId', `${pages}/prompts.$promptId.tsx`)
    ]),
    ...prefix('templates', [
      index(`${pages}/templates._index.tsx`),
      // Static path before :templateId so "new" is never read as a template id.
      route('new', `${pages}/templates.new.tsx`),
      route(':templateId', `${pages}/templates.$templateId.tsx`)
    ]),
    route('generate', `${pages}/generate.tsx`)
  ]),
  route('*', `${pages}/$.tsx`)
] satisfies RouteConfig;
