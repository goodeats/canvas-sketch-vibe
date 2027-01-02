import { SketchWorkspace } from '@features/sketches/components/sketch-workspace';
import {
  type ActionFunctionArgs,
  type LoaderFunctionArgs,
  type MetaFunction,
  useLoaderData
} from 'react-router';
import { pageMeta } from '@/lib/page-meta';
import { notFound } from './http-data.server';
import { handleSketchAction } from './sketch-action.server';

export const meta: MetaFunction<typeof loader> = ({ data: loaded }) =>
  pageMeta(loaded?.sketch.name ?? 'Sketch');

export async function loader({ context, params, request }: LoaderFunctionArgs) {
  const sketchId = params.sketchId;
  if (!sketchId) {
    notFound('Sketch not found.');
  }

  const [sketches, sketch] = await Promise.all([
    context.sketchService.listSketches(),
    context.sketchService.getSketch(sketchId)
  ]);

  if (!sketch) {
    notFound('Sketch not found.');
  }

  return { sketches, sketch, staging: new URL(request.url).hostname === 'staging.traingles.com' };
}

export function action(args: ActionFunctionArgs) {
  return handleSketchAction(args, args.params.sketchId);
}

export function SketchDetailRoute() {
  const { sketches, sketch, staging } = useLoaderData<typeof loader>();
  return <SketchWorkspace mode="edit" sketches={sketches} selectedSketch={sketch} staging={staging} />;
}

export default SketchDetailRoute;
