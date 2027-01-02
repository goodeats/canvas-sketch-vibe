import { TemplateWorkspace } from '@features/templates/components/template-workspace';
import { DEFAULT_TRIANGLE_TEMPLATE_DOCUMENT } from '@shared/templates';
import { type ActionFunctionArgs, type LoaderFunctionArgs, useLoaderData } from 'react-router';
import { pageMeta } from '@/lib/page-meta';
import { handleTemplateAction } from './template-action.server';

export function meta() {
  return pageMeta('New template');
}

export async function loader({ context }: LoaderFunctionArgs) {
  return {
    templates: await context.templateService.listTemplates(),
    // Layer ids are random per process, so the browser must use the server's copy to hydrate cleanly.
    blankDocument: DEFAULT_TRIANGLE_TEMPLATE_DOCUMENT
  };
}

export function action(args: ActionFunctionArgs) {
  return handleTemplateAction(args);
}

export function NewTemplateRoute() {
  const { templates, blankDocument } = useLoaderData<typeof loader>();
  return <TemplateWorkspace mode="new" templates={templates} blankDocument={blankDocument} />;
}

export default NewTemplateRoute;
