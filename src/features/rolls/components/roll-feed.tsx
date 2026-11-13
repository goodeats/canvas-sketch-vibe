import { type RollFeedItem, type RollFeedPage, rollDownloadName, rollFeedHref } from '@shared/rolls/feed';
import { useState } from 'react';
import { Link, useNavigation, useRevalidator } from 'react-router';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { RollCard } from './roll-card';

async function readError(response: Response): Promise<string> {
  const payload = (await response.json().catch(() => null)) as { message?: unknown } | null;
  return typeof payload?.message === 'string' ? payload.message : 'Request failed.';
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

export function RollSkeletonGrid() {
  return (
    <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3" aria-hidden="true">
      {['a', 'b', 'c', 'd', 'e', 'f'].map((slot) => (
        <li key={slot} className="overflow-hidden rounded-xl border">
          <Skeleton className="w-full rounded-none" style={{ aspectRatio: '1 / 1' }} />
        </li>
      ))}
    </ul>
  );
}

function emptyCopy(
  page: RollFeedPage
): { title: string; body: string; action?: { href: string; label: string } } | null {
  if (page.error || page.rolls.length > 0) return null;
  if (page.filters.cursor) {
    return {
      title: 'No more rolls',
      body: 'This page is past the end of the feed.',
      action: {
        href: rollFeedHref({ ...page.filters, cursor: '', prev: '' }),
        label: 'Back to the first page'
      }
    };
  }
  if (page.filters.recipe || page.filters.engine || page.filters.q) {
    return {
      title: 'No rolls match these filters',
      body: 'Try a different recipe, engine, or search.',
      action: { href: '/rolls', label: 'Clear filters' }
    };
  }
  if (page.filters.view === 'starred') {
    return {
      title: 'No starred rolls',
      body: 'Stars you set on Recent show up here.',
      action: { href: '/rolls', label: 'Back to Recent' }
    };
  }
  return {
    title: 'No stored rolls yet',
    body: 'Rolls show up here after a save. The triangle MCP tool stores every roll unless you pass save=false. The CLI stores one with --save. The hosted app reads the same library. Refresh after an agent saves.'
  };
}

export function RollFeed({ page, thumbnailSrc }: { page: RollFeedPage; thumbnailSrc?: string }) {
  const navigation = useNavigation();
  const revalidator = useRevalidator();
  const loading = navigation.state === 'loading' || revalidator.state === 'loading';
  const [stars, setStars] = useState<Record<string, boolean>>({});
  const [pending, setPending] = useState<Record<string, boolean>>({});
  const [exportErrors, setExportErrors] = useState<Record<string, string>>({});
  const [status, setStatus] = useState('');
  const filters = page.filters;
  const here = rollFeedHref(filters);
  const empty = emptyCopy(page);

  async function onStar(roll: RollFeedItem, starred: boolean) {
    const previous = stars[roll.id] ?? roll.starred;
    setPending((current) => ({ ...current, [roll.id]: true }));
    setStars((current) => ({ ...current, [roll.id]: starred }));
    try {
      const response = await fetch(`/api/rolls/${roll.id}/star`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({ starred })
      });
      if (!response.ok) throw new Error(await readError(response));
      setStatus(starred ? `Starred ${roll.recipe}.` : `Removed the star from ${roll.recipe}.`);
    } catch (error) {
      setStars((current) => ({ ...current, [roll.id]: previous }));
      setStatus(error instanceof Error ? error.message : 'Could not update the star.');
    } finally {
      setPending((current) => ({ ...current, [roll.id]: false }));
    }
  }

  async function onExport(roll: RollFeedItem, kind: 'png' | 'svg', width: string) {
    setExportErrors((current) => ({ ...current, [roll.id]: '' }));
    const params = width.trim() ? `?width=${encodeURIComponent(width.trim())}` : '';
    const response = await fetch(`/api/rolls/${roll.id}.${kind}${params}`, { headers: { accept: '*/*' } });
    if (!response.ok) {
      const message = await readError(response);
      setExportErrors((current) => ({ ...current, [roll.id]: message }));
      return;
    }
    downloadBlob(await response.blob(), rollDownloadName(roll.recipe, roll.seed, kind));
  }

  return (
    <div className="flex flex-col gap-6 p-4 md:p-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            {filters.view === 'starred' ? 'Starred' : 'Recent'}
          </h1>
          <p className="text-muted-foreground text-sm">
            Updated {page.refreshedAt.replace('T', ' ').slice(0, 16)} UTC
          </p>
        </div>
        <Button type="button" variant="outline" className="min-h-11" onClick={() => revalidator.revalidate()}>
          Refresh
        </Button>
      </div>
      <form method="get" action="/rolls" className="flex flex-wrap items-end gap-3">
        {filters.view === 'starred' ? <input type="hidden" name="view" value="starred" /> : null}
        <label className="flex min-w-40 flex-1 flex-col gap-1 text-sm">
          Recipe
          <select
            name="recipe"
            defaultValue={filters.recipe}
            className="border-input bg-background h-11 rounded-lg border px-2"
          >
            <option value="">All recipes</option>
            {page.recipes.map((recipe) => (
              <option key={recipe.id} value={recipe.name}>
                {recipe.name}
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-w-36 flex-1 flex-col gap-1 text-sm">
          Engine
          <select
            name="engine"
            defaultValue={filters.engine}
            className="border-input bg-background h-11 rounded-lg border px-2"
          >
            <option value="">All engines</option>
            {page.engines.map((engine) => (
              <option key={engine} value={engine}>
                {engine}
              </option>
            ))}
          </select>
        </label>
        <label htmlFor="roll-search" className="flex min-w-40 flex-1 flex-col gap-1 text-sm">
          Search
          <Input
            id="roll-search"
            name="q"
            defaultValue={filters.q}
            placeholder="Name, seed, or id"
            className="h-11"
          />
        </label>
        <Button type="submit" className="min-h-11">
          Apply
        </Button>
      </form>
      <p role="status" className="sr-only">
        {status}
      </p>
      {page.error ? (
        <p className="border-destructive text-destructive rounded-lg border px-3 py-2 text-sm" role="alert">
          {page.error} Filters are unchanged.
        </p>
      ) : null}
      {loading ? <RollSkeletonGrid /> : null}
      {!loading && empty ? (
        <div className="flex max-w-xl flex-col gap-3">
          <h2 className="text-lg font-medium">{empty.title}</h2>
          <p className="text-muted-foreground text-sm">{empty.body}</p>
          {empty.action ? (
            <Link to={empty.action.href} className="min-h-11 underline">
              {empty.action.label}
            </Link>
          ) : null}
        </div>
      ) : null}
      {!loading && page.rolls.length > 0 ? (
        <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {page.rolls.map((roll) => (
            <li key={roll.id}>
              <RollCard
                roll={roll}
                href={`/rolls/${roll.id}?from=${encodeURIComponent(here)}`}
                starred={stars[roll.id] ?? roll.starred}
                pending={pending[roll.id] ?? false}
                exportError={exportErrors[roll.id]}
                thumbnailSrc={thumbnailSrc}
                onStar={(starred) => void onStar(roll, starred)}
                onExport={(kind, width) => void onExport(roll, kind, width)}
              />
            </li>
          ))}
        </ul>
      ) : null}
      {!loading && (filters.cursor || page.nextCursor) ? (
        <div className="flex gap-4">
          {filters.cursor ? (
            <Link
              to={rollFeedHref({ ...filters, cursor: filters.prev, prev: '' })}
              className="min-h-11 underline"
            >
              Back
            </Link>
          ) : null}
          {page.nextCursor ? (
            <Link
              to={rollFeedHref({ ...filters, prev: filters.cursor, cursor: page.nextCursor })}
              className="min-h-11 underline"
            >
              Next
            </Link>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
