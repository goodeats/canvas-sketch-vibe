import { RollFeed } from '@features/rolls/components/roll-feed';
import type { LoaderFunctionArgs } from 'react-router';
import { useLoaderData } from 'react-router';

export function loader({ request, context }: LoaderFunctionArgs) {
  return context.rollFeed.list(new URL(request.url));
}

export function RollsIndex() {
  const page = useLoaderData<typeof loader>();
  return <RollFeed page={page} />;
}

export default RollsIndex;
