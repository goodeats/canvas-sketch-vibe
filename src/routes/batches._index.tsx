import { EmptyBatches, NewBatch } from '@features/batches/components/new-batch';
import { formatRelativeTime } from '@features/rolls/components/roll-time';
import { BATCHES_PATH, type BatchListPage, type BatchRollPage } from '@shared/rolls/batches';
import { Link, type LoaderFunctionArgs, useLoaderData } from 'react-router';
import { LibraryLayout } from '@/components/layout/library-layout';
import { Badge } from '@/components/ui/badge';
import { PageTitle } from '@/components/ui/section-header';
import { pageMeta } from '@/lib/page-meta';
export const meta = () => pageMeta('Batches');
export async function loader({ context, request }: LoaderFunctionArgs) {
  const url = new URL(request.url);
  const response = await context.batches.list(url.searchParams);
  if (!response.ok) throw response;
  const { batches, nextCursor }: BatchListPage = await response.json();
  return {
    aiAvailable: context.batches.aiAvailable(),
    recent: context.batches.recent(),
    staging: url.hostname === 'staging.traingles.com',
    nextCursor,
    rows: await Promise.all(
      batches.map(async ({ id, name, createdAt, counts, spec, baseRecipeId }) => {
        const { rolls }: BatchRollPage = await (
          await context.batches.rolls(id, new URLSearchParams({ limit: '4' }))
        ).json();
        const base = (spec as { base?: string | { name?: string } } | null)?.base;
        return {
          id,
          name,
          createdAt,
          counts,
          recipe: typeof base === 'string' ? base : (base?.name ?? baseRecipeId ?? 'Inline recipe'),
          ids: rolls.map((r) => r.id)
        };
      })
    )
  };
}
export default function Batches() {
  const { rows, recent, aiAvailable, staging, nextCursor } = useLoaderData<typeof loader>();
  return (
    <LibraryLayout section="batches" title={<PageTitle>Batches</PageTitle>} staging={staging}>
      <div className="library-page divide-y px-4">
        <div className="flex justify-end py-3">
          <NewBatch aiAvailable={aiAvailable} recent={recent} />
        </div>
        {!rows.length && <EmptyBatches />}
        {rows.map((row) => (
          <Link
            className="flex flex-wrap items-center justify-between gap-4 py-5 hover:bg-state-hover"
            key={row.id}
            to={`${BATCHES_PATH}/${row.id}`}
          >
            <div className="grid min-w-0 gap-2">
              <h2 className="truncate font-medium">{row.name}</h2>
              <p className="text-muted-foreground text-sm">
                {row.recipe} ·{' '}
                <time suppressHydrationWarning dateTime={row.createdAt}>
                  {formatRelativeTime(row.createdAt)}
                </time>
              </p>
              <div className="flex flex-wrap gap-1">
                {Object.entries(row.counts).map(([key, count]) => (
                  <Badge key={key} variant="secondary">
                    {count} {key}
                  </Badge>
                ))}
              </div>
              <progress
                aria-label="Reviewed"
                className="h-1 w-full accent-primary"
                value={row.counts.total - row.counts.unreviewed}
                max={row.counts.total || 1}
              />
            </div>
            <div className="flex gap-1">
              {row.ids.map((id) => (
                <img
                  key={id}
                  alt=""
                  loading="lazy"
                  className="size-16 rounded object-contain bg-muted"
                  src={`/api/rolls/${id}.thumb.webp?w=160`}
                />
              ))}
            </div>
          </Link>
        ))}
        {nextCursor && (
          <Link className="py-4" to={`?cursor=${encodeURIComponent(nextCursor)}`}>
            Older batches
          </Link>
        )}
      </div>
    </LibraryLayout>
  );
}
