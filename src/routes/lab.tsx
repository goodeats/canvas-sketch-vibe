/**
 * Worked copy of `.cursor/skills/responsive-route/template-route.tsx`.
 * New signed-in pages start from that file, then register in `app/routes.ts`.
 */
import { RollsShell } from '@features/rolls/components/rolls-shell';
import { Link, type LoaderFunctionArgs, useLoaderData } from 'react-router';

export function loader({ request }: LoaderFunctionArgs) {
  return { staging: new URL(request.url).hostname === 'staging.traingles.com' };
}

export function LabRoute() {
  const { staging } = useLoaderData<typeof loader>();
  return (
    <RollsShell
      section="lab"
      view="recent"
      staging={staging}
      right={
        <section className="flex flex-col gap-2 p-4">
          <h2 className="text-sm font-medium">Lab</h2>
          <p className="text-muted-foreground text-sm">Lab controls will plug in here.</p>
        </section>
      }
    >
      <main className="flex min-w-0 flex-col gap-4 p-4 md:p-6">
        <h1 className="text-2xl font-semibold tracking-tight">Editor coming soon</h1>
        <p className="text-muted-foreground text-sm">
          Lab is the canvas for designing a recipe. The rolls library stays on Recent and Starred.
        </p>
        <Link to="/rolls" className="inline-flex min-h-11 items-center underline">
          Back to Rolls
        </Link>
      </main>
    </RollsShell>
  );
}

export default LabRoute;
