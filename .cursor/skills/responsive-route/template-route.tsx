/**
 * Copy to src/routes/<name>.tsx, then register the module in app/routes.ts.
 * Lab (src/routes/lab.tsx) is the filled-in copy of this file.
 * RollsShell is AppPanels plus the library nav, bottom tabs, and wordmark.
 */
import { RollsShell } from '@features/rolls/components/rolls-shell';
import { Link, type LoaderFunctionArgs, useLoaderData } from 'react-router';

export function loader({ request }: LoaderFunctionArgs) {
  return { staging: new URL(request.url).hostname === 'staging.traingles.com' };
}

export function ExampleRoute() {
  const { staging } = useLoaderData<typeof loader>();
  return (
    <RollsShell
      section="lab"
      starred={false}
      staging={staging}
      right={
        <section className="flex flex-col gap-2 p-4">
          <h2 className="text-sm font-medium">Details</h2>
          <p className="text-muted-foreground text-sm">Context for this page goes in the right panel.</p>
        </section>
      }
    >
      <main className="flex min-w-0 flex-col gap-4 p-4 md:p-6">
        <h1 className="text-2xl font-semibold tracking-tight">Page title</h1>
        <p className="text-muted-foreground text-sm">One column on a phone. Enhance at md, lg, and xl.</p>
        <Link to="/rolls" className="inline-flex min-h-11 items-center underline">
          Back to Rolls
        </Link>
      </main>
    </RollsShell>
  );
}

export default ExampleRoute;
