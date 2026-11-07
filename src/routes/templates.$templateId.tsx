import { TemplateWorkspace } from '@features/templates/components/template-workspace';
import { getTemplateExampleById } from '@shared/templates';
import { type LoaderFunctionArgs, useLoaderData } from 'react-router';
import { notFound } from './http-data.server';

export function loader({ params }: LoaderFunctionArgs) {
  const templateId = params.templateId;
  if (!templateId || !getTemplateExampleById(templateId)) {
    notFound('Template not found.');
  }

  return { templateId };
}

export function TemplateDetailRoute() {
  const { templateId } = useLoaderData<typeof loader>();
  return <TemplateWorkspace mode="detail" templateId={templateId} />;
}

export default TemplateDetailRoute;
