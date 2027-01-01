import { RollsShell } from '@features/rolls/components/rolls-shell';
import { SavedDesignsList } from '@features/saved-designs/components/saved-designs-list';
import {
  listSavedStyles,
  type PaletteSummary,
  parseRenamePaletteForm,
  parseSavedDesignId,
  type SavedDesignActionResult
} from '@shared/saved-designs';
import { type ActionFunctionArgs, type LoaderFunctionArgs, useActionData, useLoaderData } from 'react-router';
import { pageMeta } from '@/lib/page-meta';

export function loader({ request, context }: LoaderFunctionArgs) {
  const designs: PaletteSummary[] = context.savedDesigns.list();
  return {
    staging: new URL(request.url).hostname === 'staging.traingles.com',
    styles: listSavedStyles(context.savedDesigns, request.url),
    designs
  };
}

export async function action({ request, context }: ActionFunctionArgs): Promise<SavedDesignActionResult> {
  const form = await request.formData();
  const intent = String(form.get('intent') ?? '');
  try {
    switch (intent) {
      case 'rename': {
        const id = parseSavedDesignId(form.get('designId'));
        const { name } = parseRenamePaletteForm(Object.fromEntries(form));
        const design = context.savedDesigns.rename(id, name);
        return { ok: true, message: `“${design.name}” renamed.` };
      }
      case 'delete': {
        context.savedDesigns.delete(parseSavedDesignId(form.get('designId')));
        return {
          ok: true,
          message: 'Saved design deleted. Linked recipes keep their snapshotted colors.'
        };
      }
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

export function meta() {
  return pageMeta('Saved Designs');
}

export function SavedDesignsIndexRoute() {
  const { staging, styles, designs } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const linked = designs.reduce((total, design) => total + design.linkCount, 0);
  return (
    <RollsShell
      section="saved-designs"
      starred={false}
      staging={staging}
      right={
        <section className="flex flex-col gap-2 p-4">
          <h2 className="text-sm font-medium">Saved designs</h2>
          <p className="text-muted-foreground text-sm leading-6">
            Open a palette or style to start a new Lab canvas with a copy.
          </p>
          <dl className="mt-2 grid grid-cols-2 gap-2 text-sm">
            <dt className="text-muted-foreground">Palettes</dt>
            <dd className="text-right font-mono tabular-nums">{designs.length}</dd>
            <dt className="text-muted-foreground">Live links</dt>
            <dd className="text-right font-mono tabular-nums">{linked}</dd>
          </dl>
        </section>
      }
    >
      <SavedDesignsList styles={styles} designs={designs} result={result} />
    </RollsShell>
  );
}

export default SavedDesignsIndexRoute;
