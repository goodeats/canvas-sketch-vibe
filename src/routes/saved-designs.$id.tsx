import { RollsShell } from '@features/rolls/components/rolls-shell';
import { SavedDesignDetailView } from '@features/saved-designs/components/saved-design-detail-view';
import {
  findSavedDesign,
  paletteLinkLabel,
  parseRenamePaletteForm,
  SAVED_DESIGNS_PATH,
  type SavedDesignActionResult
} from '@shared/saved-designs';
import {
  type ActionFunctionArgs,
  data,
  type LoaderFunctionArgs,
  type MetaFunction,
  redirect,
  useActionData,
  useLoaderData
} from 'react-router';
import { GalleryErrorPage, GeneralErrorBoundary } from '@/components/error-boundary';
import { pageMeta } from '@/lib/page-meta';

export function loader({ params, request, context }: LoaderFunctionArgs) {
  const designId = params.id;
  const design = designId ? findSavedDesign(context.savedDesigns, designId) : null;
  if (!design) throw data({ message: 'That saved design does not exist.' }, { status: 404 });
  return {
    staging: new URL(request.url).hostname === 'staging.traingles.com',
    design
  };
}

export async function action({
  request,
  params,
  context
}: ActionFunctionArgs): Promise<SavedDesignActionResult | Response> {
  const designId = params.id;
  if (!designId) throw data({ message: 'That saved design does not exist.' }, { status: 404 });
  const form = await request.formData();
  const intent = String(form.get('intent') ?? '');
  try {
    switch (intent) {
      case 'rename': {
        const { name } = parseRenamePaletteForm(Object.fromEntries(form));
        const design = context.savedDesigns.rename(designId, name);
        return { ok: true, message: `“${design.name}” saved.` };
      }
      case 'delete':
        context.savedDesigns.delete(designId);
        return redirect(SAVED_DESIGNS_PATH);
      default:
        return { ok: false, message: 'Unknown action.' };
    }
  } catch (error) {
    return {
      ok: false,
      message: error instanceof Error && error.message ? error.message : 'Could not save that change.'
    };
  }
}

export const meta: MetaFunction<typeof loader> = ({ data: loaderData }) =>
  pageMeta(loaderData?.design.name ?? 'Saved design');

export function SavedDesignDetailRoute() {
  const { staging, design } = useLoaderData<typeof loader>();
  const result = useActionData<SavedDesignActionResult>();
  return (
    <RollsShell
      section="saved-designs"
      starred={false}
      staging={staging}
      right={
        design.kind === 'style' ? undefined : (
          <section className="flex flex-col gap-2 p-4">
            <h2 className="text-sm font-medium">Palette details</h2>
            <p className="text-muted-foreground text-sm leading-6">
              Hex colors stay on the recipes that already applied this palette. Deleting only drops the named
              entry and live links.
            </p>
            <p className="text-muted-foreground mt-2 text-xs">
              {design.colors.length} {design.colors.length === 1 ? 'color' : 'colors'} ·{' '}
              {paletteLinkLabel(design.linkCount)}
            </p>
          </section>
        )
      }
    >
      <SavedDesignDetailView design={design} result={result} />
    </RollsShell>
  );
}

export function SavedDesignDetailErrorBoundary() {
  return (
    <GeneralErrorBoundary
      statusHandlers={{
        404: () => (
          <GalleryErrorPage
            status={404}
            title="That saved design does not exist."
            body="It may have been deleted, or the link is wrong."
            backHref={SAVED_DESIGNS_PATH}
            backLabel="Back to Saved designs"
          />
        )
      }}
    />
  );
}

export { SavedDesignDetailErrorBoundary as ErrorBoundary };
export default SavedDesignDetailRoute;
