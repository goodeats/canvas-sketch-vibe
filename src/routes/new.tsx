import { SketchWorkspace } from '@features/sketches/components/sketch-workspace';
import { type ActionFunctionArgs, type LoaderFunctionArgs, useLoaderData } from 'react-router';
import { pageMeta } from '@/lib/page-meta';
import { handleSketchAction } from './sketch-action.server';

export function meta() {
  return pageMeta('New sketch');
}

export async function loader({ context, request }: LoaderFunctionArgs) {
  return {
    sketches: await context.sketchService.listSketches(),
    staging: new URL(request.url).hostname === 'staging.traingles.com'
  };
}

export function action(args: ActionFunctionArgs) {
  return handleSketchAction(args);
}

export function NewSketchRoute() {
  const { sketches, staging } = useLoaderData<typeof loader>();
  return <SketchWorkspace mode="new" sketches={sketches} staging={staging} />;
}

export default NewSketchRoute;
