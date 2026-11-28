import { DocsView } from '@features/docs/docs-view';
import type { LoaderFunctionArgs } from 'react-router';
import { useLoaderData } from 'react-router';

export function loader({ request }: LoaderFunctionArgs) {
  return { staging: new URL(request.url).hostname === 'staging.traingles.com' };
}

export function meta() {
  return [{ title: 'Presets · Canvas Sketch Vibe' }];
}

export function DocsPresetsRoute() {
  const { staging } = useLoaderData<typeof loader>();
  return <DocsView doc="presets" staging={staging} />;
}

export default DocsPresetsRoute;
