import { SketchWorkspace } from '@features/sketches/components/sketch-workspace';
import { type ActionFunctionArgs, type LoaderFunctionArgs, useLoaderData } from 'react-router';
import { handleSketchAction } from './sketch-action.server';

export async function loader({ context }: LoaderFunctionArgs) {
  return { sketches: await context.sketchService.listSketches() };
}

export function action(args: ActionFunctionArgs) {
  return handleSketchAction(args);
}

export function NewSketchRoute() {
  const { sketches } = useLoaderData<typeof loader>();
  return <SketchWorkspace mode="new" sketches={sketches} />;
}

export default NewSketchRoute;
