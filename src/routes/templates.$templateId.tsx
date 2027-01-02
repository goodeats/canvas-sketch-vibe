import { TemplateWorkspace } from '@features/templates/components/template-workspace';
import {
  type ActionFunctionArgs,
  type LoaderFunctionArgs,
  type MetaFunction,
  useLoaderData
} from 'react-router';
import { pageMeta } from '@/lib/page-meta';
import { notFound } from './http-data.server';
import { handleTemplateAction } from './template-action.server';

export const meta: MetaFunction<typeof loader> = ({ data: loaded }) =>
  pageMeta(loaded?.template.name ?? 'Template');

export async function loader({ context, params, request }: LoaderFunctionArgs) {
  const templateId = params.templateId;
  if (!templateId) {
    notFound('Template not found.');
  }

  const [templates, template] = await Promise.all([
    context.templateService.listTemplates(),
    context.templateService.getTemplate(templateId)
  ]);

  if (!template) {
    notFound('Template not found.');
  }

  return {
    templates,
    template,
    staging: new URL(request.url).hostname === 'staging.traingles.com'
  };
}

export function action(args: ActionFunctionArgs) {
  return handleTemplateAction(args, args.params.templateId);
}

export function TemplateDetailRoute() {
  const { templates, template, staging } = useLoaderData<typeof loader>();
  return (
    <TemplateWorkspace
      mode="detail"
      templates={templates}
      selectedTemplate={template}
      staging={staging}
    />
  );
}

export default TemplateDetailRoute;
