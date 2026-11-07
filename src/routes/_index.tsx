import { SketchWorkspace } from '@features/sketches/components/sketch-workspace';
import { type LoaderFunctionArgs, redirect, useLoaderData } from 'react-router';

export async function loader({ context }: LoaderFunctionArgs) {
  const sketches = await context.sketchService.listSketches();
  if (sketches[0]) {
    return redirect(`/sketches/${sketches[0].id}`);
  }

  return { sketches };
}

export function IndexRoute() {
  const { sketches } = useLoaderData<typeof loader>();
  return <SketchWorkspace mode="list" sketches={sketches} />;
}

export default IndexRoute;
