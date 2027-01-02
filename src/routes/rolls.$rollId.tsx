import { RollDetailPanel, RollDetailProvider, RollDetailStage } from '@features/rolls/components/roll-detail';
import { RollsShell } from '@features/rolls/components/rolls-shell';
import { isStarredFeedHref, rollsReturnPath } from '@shared/rolls/feed';
import type { RollThread } from '@shared/rolls/thread';
import {
  data,
  type LoaderFunctionArgs,
  type MetaFunction,
  useLoaderData,
  useOutletContext,
  useSearchParams
} from 'react-router';
import { GalleryErrorPage, GeneralErrorBoundary } from '@/components/error-boundary';
import { pageMeta } from '@/lib/page-meta';

export const meta: MetaFunction<typeof loader> = ({ data: loaded }) =>
  pageMeta(loaded?.roll.recipe ?? 'Roll');

export function loader({ request, params, context }: LoaderFunctionArgs) {
  const rollId = params.rollId;
  if (!rollId) throw data({ message: 'That roll is not in the library.' }, { status: 404 });
  const roll = context.rollFeed.find(rollId);
  if (!roll) throw data({ message: 'That roll is not in the library.' }, { status: 404 });
  const thread = context.rollFeed.thread(rollId);
  if (thread.kind !== 'json' || thread.status !== 200) {
    throw data({ message: 'That roll is not in the library.' }, { status: 404 });
  }
  return {
    roll,
    thread: thread.body as RollThread,
    currentEngine: context.rollFeed.currentEngine,
    origin: new URL(request.url).origin,
    share: context.shares.findForRoll(rollId)
  };
}

export function RollDetailRoute() {
  const { roll, thread, currentEngine, origin, share } = useLoaderData<typeof loader>();
  const { staging } = useOutletContext<{ staging: boolean }>();
  const [params] = useSearchParams();
  const backHref = rollsReturnPath(params.get('from'));
  return (
    <RollDetailProvider roll={roll} thread={thread} currentEngine={currentEngine} backHref={backHref}>
      <RollsShell
        section="detail"
        starred={isStarredFeedHref(backHref)}
        staging={staging}
        defaultRightOpen
        right={<RollDetailPanel share={share} origin={origin} />}
      >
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
          <GalleryErrorPage
            status={404}
            title="That roll is not in the library."
            body="It may have been deleted, or the link is wrong."
          />
        )
      }}
    />
  );
}

export { RollDetailErrorBoundary as ErrorBoundary };
export default RollDetailRoute;
