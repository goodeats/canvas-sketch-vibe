import { ENGINE_VERSION, newSeed } from '@canvas-sketch-vibe/triangle-core';
import { blankRecipe } from '@features/lab/lab-draft';
import { LabEditor } from '@features/lab/lab-editor';
import { findSavedDesign } from '@shared/saved-designs';
import type { LoaderFunctionArgs } from 'react-router';
import { useLoaderData } from 'react-router';
import { pageMeta } from '@/lib/page-meta';

export function meta() {
  return pageMeta('Lab');
}

export function loader({ request, context }: LoaderFunctionArgs) {
  const url = new URL(request.url);
  const id = url.searchParams.get('design');
  if (id) {
    const design = findSavedDesign(context.savedDesigns, id);
    if (!design) throw new Response('Saved design unavailable', { status: 404 });
    const recipe = blankRecipe();
    const palette = design.kind === 'palette' ? design : design.linkedPalette;
    if (palette) recipe.layers[0].designs.palette = [...palette.colors];
    if (design.kind === 'style') {
      if (design.palette && !palette) throw new Response('Style palette unavailable', { status: 404 });
      const { surface, id, name, updatedAt } = design;
      Object.assign(recipe, { surface, style: { id, name, updatedAt } });
    }
    return {
      ...context.rollFeed.openLab(new URL('/lab', url)),
      staging: url.hostname === 'staging.traingles.com',
      source: {
        kind: 'preset' as const,
        recipe,
        seed: newSeed(),
        name: design.name,
        parentRollId: null,
        engineVersion: ENGINE_VERSION
      }
    };
  }
  return {
    staging: url.hostname === 'staging.traingles.com',
    ...context.rollFeed.openLab(url)
  };
}

export function LabRoute() {
  const data = useLoaderData<typeof loader>();
  return <LabEditor open={data} staging={data.staging} />;
}

export default LabRoute;
