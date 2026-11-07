import { TemplateWorkspace } from '@features/templates/components/template-workspace';
import { useParams } from 'react-router-dom';

export function TemplateDetailRoute() {
  const { templateId } = useParams();

  return <TemplateWorkspace mode="detail" templateId={templateId} />;
}

export default TemplateDetailRoute;
