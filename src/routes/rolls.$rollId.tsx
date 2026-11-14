import { RollDetailPanel, RollDetailProvider, RollDetailStage } from '@features/rolls/components/roll-detail';
import { RollsShell } from '@features/rolls/components/rolls-shell';
import type { RollView } from '@shared/rolls/feed';
import { rollsReturnPath } from '@shared/rolls/feed';
import type { RollThread } from '@shared/rolls/thread';
import {
  data,
  Link,
  type LoaderFunctionArgs,
  useLoaderData,
  useOutletContext,
  useSearchParams
} from 'react-router';
import { GeneralErrorBoundary } from '@/components/error-boundary';

export function loader({ params, context }: LoaderFunctionArgs) {
  const rollId = params.rollId;
  if (!rollId) throw data({ message: 'That roll is not in the library.' }, { status: 404 });
  const roll = context.rollFeed.find(rollId);
  if (!roll) throw data({ message: 'That roll is not in the library.' }, { status: 404 });
  const thread = context.rollFeed.thread(rollId);
  if (thread.kind !== 'json' || thread.status !== 200) {
    throw data({ message: 'That roll is not in the library.' }, { status: 404 });
  }
  return { roll, thread: thread.body as RollThread, currentEngine: context.rollFeed.currentEngine };
}

export function RollDetailRoute() {
  const { roll, thread, currentEngine } = useLoaderData<typeof loader>();
  const { staging } = useOutletContext<{ staging: boolean }>();
  const [params] = useSearchParams();
  const backHref = rollsReturnPath(params.get('from'));
  const from = params.get('from') ?? '';
  const view: RollView =
    from.includes('view=starred') || params.get('view') === 'starred' ? 'starred' : 'recent';
  return (
    <RollDetailProvider roll={roll} thread={thread} currentEngine={currentEngine} backHref={backHref}>
      <RollsShell section="detail" view={view} staging={staging} defaultRightOpen right={<RollDetailPanel />}>
        <RollDetailStage />
      </RollsShell>
    </RollDetailProvider>
  );
}

export function RollDetailErrorBoundary() {
  return (
    <GeneralErrorBoundary
      statusHandlers={{
        404: () => (
          <div className="flex flex-col items-start gap-4 p-4">
            <h1 className="text-2xl font-semibold tracking-tight">That roll is not in the library.</h1>
            <Link to="/rolls" className="inline-flex min-h-11 items-center underline">
              Back to Rolls
            </Link>
          </div>
        )
      }}
    />
  );
}

export { RollDetailErrorBoundary as ErrorBoundary };
export default RollDetailRoute;
