import { RollDetail } from '@features/rolls/components/roll-detail';
import { rollsReturnPath } from '@shared/rolls/feed';
import { data, Link, type LoaderFunctionArgs, useLoaderData, useSearchParams } from 'react-router';
import { GeneralErrorBoundary } from '@/components/error-boundary';

export function loader({ params, context }: LoaderFunctionArgs) {
  const rollId = params.rollId;
  if (!rollId) throw data({ message: 'That roll is not in the library.' }, { status: 404 });
  const roll = context.rollFeed.find(rollId);
  if (!roll) throw data({ message: 'That roll is not in the library.' }, { status: 404 });
  return { roll };
}

export function RollDetailRoute() {
  const { roll } = useLoaderData<typeof loader>();
  const [params] = useSearchParams();
  return <RollDetail roll={roll} backHref={rollsReturnPath(params.get('from'))} />;
}

export function RollDetailErrorBoundary() {
  return (
    <GeneralErrorBoundary
      statusHandlers={{
        404: () => (
          <div className="flex flex-col items-start gap-4 p-6">
            <h1 className="text-2xl font-semibold tracking-tight">That roll is not in the library.</h1>
            <Link to="/rolls" className="min-h-11 underline">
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
