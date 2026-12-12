import { TemplateWorkspace } from '@features/templates/components/template-workspace';
import { TRIANGLE_TEMPLATE_EXAMPLES } from '@shared/templates';
import { pageMeta } from '@/lib/page-meta';

export function meta() {
  return pageMeta('Templates');
}

export function loader() {
  return { examples: TRIANGLE_TEMPLATE_EXAMPLES };
}

export function TemplatesIndexRoute() {
  return <TemplateWorkspace mode="list" />;
}

export default TemplatesIndexRoute;
