import { TemplateWorkspace } from '@features/templates/components/template-workspace';
import { getTemplateExampleById } from '@shared/templates';
import { type LoaderFunctionArgs, type MetaFunction, useLoaderData } from 'react-router';
import { pageMeta } from '@/lib/page-meta';
import { notFound } from './http-data.server';

export const meta: MetaFunction<typeof loader> = ({ data: loaded }) => pageMeta(loaded?.name ?? 'Template');

export function loader({ params }: LoaderFunctionArgs) {
  const templateId = params.templateId;
  const template = templateId ? getTemplateExampleById(templateId) : undefined;
  if (!templateId || !template) {
    notFound('Template not found.');
  }

  return { templateId, name: template.name };
}

export function TemplateDetailRoute() {
  const { templateId } = useLoaderData<typeof loader>();
  return <TemplateWorkspace mode="detail" templateId={templateId} />;
}

export default TemplateDetailRoute;
