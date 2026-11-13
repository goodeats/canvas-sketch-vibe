import { RollsShell } from '@features/rolls/components/rolls-shell';
import { Link, type LoaderFunctionArgs, useLoaderData } from 'react-router';

export function loader({ request }: LoaderFunctionArgs) {
  return { staging: new URL(request.url).hostname === 'staging.traingles.com' };
}

export function LabRoute() {
  const { staging } = useLoaderData<typeof loader>();
  return (
    <RollsShell section="lab" view="recent" staging={staging}>
      <div className="flex max-w-xl flex-col gap-3 p-6">
        <h1 className="text-2xl font-semibold tracking-tight">Editor coming soon</h1>
        <p className="text-muted-foreground text-sm">
          Lab is the canvas for designing a recipe. The rolls library stays on Recent and Starred.
        </p>
        <Link to="/rolls" className="min-h-11 underline">
          Back to Rolls
        </Link>
      </div>
    </RollsShell>
  );
}

export default LabRoute;
