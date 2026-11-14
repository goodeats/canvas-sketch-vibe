import { SketchWorkspace } from '@features/sketches/components/sketch-workspace';
import { type ActionFunctionArgs, type LoaderFunctionArgs, useLoaderData } from 'react-router';
import { notFound } from './http-data.server';
import { handleSketchAction } from './sketch-action.server';

export async function loader({ context, params }: LoaderFunctionArgs) {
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

  return { sketches, sketch };
}

export function action(args: ActionFunctionArgs) {
  return handleSketchAction(args, args.params.sketchId);
}

export function SketchDetailRoute() {
  const { sketches, sketch } = useLoaderData<typeof loader>();
  return <SketchWorkspace mode="edit" sketches={sketches} selectedSketch={sketch} />;
}

export default SketchDetailRoute;
