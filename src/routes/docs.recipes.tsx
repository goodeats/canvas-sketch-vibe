import { DocsView } from '@features/docs/docs-view';
import type { LoaderFunctionArgs } from 'react-router';
import { useLoaderData } from 'react-router';
import { pageMeta } from '@/lib/page-meta';

export function loader({ request }: LoaderFunctionArgs) {
  return { staging: new URL(request.url).hostname === 'staging.traingles.com' };
}

export function meta() {
  return pageMeta('Recipes');
}

export function DocsRecipesRoute() {
  const { staging } = useLoaderData<typeof loader>();
  return <DocsView doc="recipes" staging={staging} />;
}

export default DocsRecipesRoute;
