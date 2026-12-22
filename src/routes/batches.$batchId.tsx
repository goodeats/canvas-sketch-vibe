import { Review } from '@features/batches/components/review';
import type { BatchDetail, BatchRoll, BatchRollPage } from '@shared/rolls/batches';
import { type LoaderFunctionArgs, useLoaderData } from 'react-router';
import { LibraryLayout } from '@/components/layout/library-layout';
import { PageTitle } from '@/components/ui/section-header';
import { pageMeta } from '@/lib/page-meta';
export const meta = () => pageMeta('Batch review');
export async function loader({ context, request, params }: LoaderFunctionArgs) {
  const response = await context.batches.detail(params.batchId ?? '');
  if (!response.ok) throw response;
  const { id, name }: BatchDetail = await response.json();
  const rolls: BatchRoll[] = [];
  const query = new URLSearchParams({ limit: '500' });
  while (true) {
    const result = await context.batches.rolls(id, query);
    if (!result.ok) throw result;
    const page: BatchRollPage = await result.json();
    rolls.push(...page.rolls);
    if (!page.nextCursor) break;
    query.set('cursor', page.nextCursor);
  }
  return { id, name, rolls, staging: new URL(request.url).hostname === 'staging.traingles.com' };
}
export default function Batch() {
  const { id, name, rolls, staging } = useLoaderData<typeof loader>();
  return (
    <LibraryLayout section="batches" title={<PageTitle>{name}</PageTitle>} staging={staging}>
      <Review key={id} id={id} initial={rolls} />
    </LibraryLayout>
  );
}
