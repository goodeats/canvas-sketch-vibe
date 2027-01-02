import { TemplateWorkspace } from '@features/templates/components/template-workspace';
import { type ActionFunctionArgs, type LoaderFunctionArgs, useLoaderData } from 'react-router';
import { pageMeta } from '@/lib/page-meta';
import { handleTemplateAction } from './template-action.server';

export function meta() {
  return pageMeta('Templates');
}

export async function loader({ context, request }: LoaderFunctionArgs) {
  return {
    templates: await context.templateService.listTemplates(),
    staging: new URL(request.url).hostname === 'staging.traingles.com'
  };
}

export function action(args: ActionFunctionArgs) {
  return handleTemplateAction(args);
}

export function TemplatesIndexRoute() {
  const { templates, staging } = useLoaderData<typeof loader>();
  return <TemplateWorkspace mode="list" templates={templates} staging={staging} />;
}

export default TemplatesIndexRoute;
