import { RollsShell } from '@features/rolls/components/rolls-shell';
import { SharesList } from '@features/rolls/components/shares-list';
import type { LoaderFunctionArgs, MetaFunction } from 'react-router';
import { useLoaderData } from 'react-router';
import { pageMeta } from '@/lib/page-meta';

export function loader({ request, context }: LoaderFunctionArgs) {
  return {
    staging: new URL(request.url).hostname === 'staging.traingles.com',
    shares: context.shares.list()
  };
}

export const meta: MetaFunction = () => pageMeta('Shared');

export function SharesRoute() {
  const { staging, shares } = useLoaderData<typeof loader>();
  return (
    <RollsShell
      section="shares"
      starred={false}
      staging={staging}
      right={
        <section className="flex flex-col gap-2 p-4">
          <h2 className="text-sm font-medium">Unlisted links</h2>
          <p className="text-muted-foreground text-sm leading-6">
            A share is a capability: anyone with the slug can read the stored PNG. The recipe and seed stay
            hidden unless you turn them on for that roll.
          </p>
        </section>
      }
    >
      <SharesList initialShares={shares} />
    </RollsShell>
  );
}

export default SharesRoute;
