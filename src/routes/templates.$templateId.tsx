import { useParams } from 'react-router-dom';
import { TemplateWorkspace } from '@features/templates/components/template-workspace';

export function TemplateDetailRoute() {
  const { templateId } = useParams();

  return <TemplateWorkspace mode="detail" templateId={templateId} />;
}
