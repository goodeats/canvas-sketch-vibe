import { type RollFeedItem, type RollFeedPage, rollDownloadName, rollFeedHref } from '@shared/rolls/feed';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigation, useRevalidator } from 'react-router';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { JustifiedGrid, JustifiedItem } from './justified-grid';
import { RollArt } from './roll-art';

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

const skeletonRatios = [1.5, 1, 0.8, 1.25, 1, 0.7];

export function RollSkeletonGrid() {
  return (
    <JustifiedGrid>
      {skeletonRatios.map((ratio, index) => (
        <JustifiedItem key={`${ratio}-${index}`} ratio={ratio}>
          <Skeleton className="size-full rounded-[6px]" />
        </JustifiedItem>
      ))}
    </JustifiedGrid>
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
      action: { href: rollFeedHref({ view: page.filters.view }), label: 'Clear filters' }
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
    body: 'Rolls show up here after a save.',
    action: { href: '/lab', label: 'Open Lab' }
  };
}

function withCurrent(values: string[], current: string): string[] {
  if (!current || values.includes(current)) return values;
  return [current, ...values];
}

export function RollFeed({ page, thumbnailSrc }: { page: RollFeedPage; thumbnailSrc?: string }) {
  const navigation = useNavigation();
  const revalidator = useRevalidator();
  const loading = navigation.state === 'loading' || revalidator.state === 'loading';
  const [stars, setStars] = useState<Record<string, boolean>>({});
  const [pending, setPending] = useState<Record<string, boolean>>({});
  const [exportErrors, setExportErrors] = useState<Record<string, string>>({});
  const [status, setStatus] = useState('');
  const formRef = useRef<HTMLFormElement>(null);
  const recipeRef = useRef<HTMLInputElement>(null);
  const engineRef = useRef<HTMLInputElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const filters = page.filters;
  const here = rollFeedHref(filters);
  const empty = emptyCopy(page);
  const recipes = withCurrent(
    page.recipes.map((recipe) => recipe.name),
    filters.recipe
  );
  const engines = withCurrent(page.engines, filters.engine);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        (target.isContentEditable ||
          target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT')
      ) {
        return;
      }
      event.preventDefault();
      searchRef.current?.focus();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  function submitFilter(name: 'recipe' | 'engine', value: string) {
    const input = name === 'recipe' ? recipeRef.current : engineRef.current;
    if (input) input.value = value === 'all' ? '' : value;
    formRef.current?.requestSubmit();
  }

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

  async function onCopy(roll: RollFeedItem) {
    try {
      await navigator.clipboard.writeText(roll.id);
      setStatus(`Copied roll id ${roll.id}.`);
    } catch {
      setStatus('Could not copy the roll id.');
    }
  }

  const chips = [
    filters.recipe
      ? {
          key: 'recipe',
          label: filters.recipe,
          href: rollFeedHref({ ...filters, recipe: '', cursor: '', prev: '' })
        }
      : null,
    filters.engine
      ? {
          key: 'engine',
          label: filters.engine,
          href: rollFeedHref({ ...filters, engine: '', cursor: '', prev: '' })
        }
      : null,
    filters.q
      ? { key: 'q', label: filters.q, href: rollFeedHref({ ...filters, q: '', cursor: '', prev: '' }) }
      : null
  ].filter((chip): chip is { key: string; label: string; href: string } => chip !== null);

  return (
    <div className="flex flex-col gap-4">
      <form ref={formRef} method="get" action="/rolls" className="sticky top-[var(--app-topbar,0px)] z-20">
        <noscript>
          <div className="flex flex-wrap items-end gap-2 px-4 py-2">
            {filters.view === 'starred' ? <input type="hidden" name="view" value="starred" /> : null}
            <label className="flex flex-col gap-1 text-sm">
              Recipe
              <select
                name="recipe"
                defaultValue={filters.recipe}
                className="border-input bg-background h-11 w-full min-w-0 rounded-lg border px-2 text-base"
              >
                <option value="">All recipes</option>
                {recipes.map((recipe) => (
                  <option key={recipe} value={recipe}>
                    {recipe}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-sm">
              Engine
              <select
                name="engine"
                defaultValue={filters.engine}
                className="border-input bg-background h-11 w-full min-w-0 rounded-lg border px-2 text-base"
              >
                <option value="">All engines</option>
                {engines.map((engine) => (
                  <option key={engine} value={engine}>
                    {engine}
                  </option>
                ))}
              </select>
            </label>
            <Button type="submit" className="min-h-11">
              Apply
            </Button>
          </div>
        </noscript>
        {filters.view === 'starred' ? <input type="hidden" name="view" value="starred" /> : null}
        <input ref={recipeRef} type="hidden" name="recipe" defaultValue={filters.recipe} />
        <input ref={engineRef} type="hidden" name="engine" defaultValue={filters.engine} />
        <div className="flex min-h-14 flex-col gap-2 bg-background/80 px-3 py-2 backdrop-blur sm:flex-row sm:flex-wrap sm:items-center sm:px-4">
          <h1 className="text-xl font-medium tracking-tight">
            {filters.view === 'starred' ? 'Starred' : 'Recent'}
          </h1>
          <div className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-end">
            <Input
              ref={searchRef}
              id="roll-search"
              name="q"
              defaultValue={filters.q}
              placeholder="Name, seed, or id"
              aria-label="Search"
              className="h-11 w-full min-w-0 text-base sm:max-w-64"
            />
            <Select value={filters.recipe || 'all'} onValueChange={(value) => submitFilter('recipe', value)}>
              <SelectTrigger
                type="button"
                aria-label="Recipe"
                className="h-11! w-full min-w-0 text-base sm:w-auto sm:min-w-36"
              >
                <SelectValue placeholder="All recipes" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All recipes</SelectItem>
                {recipes.map((recipe) => (
                  <SelectItem key={recipe} value={recipe}>
                    {recipe}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={filters.engine || 'all'} onValueChange={(value) => submitFilter('engine', value)}>
              <SelectTrigger
                type="button"
                aria-label="Engine"
                className="h-11! w-full min-w-0 text-base sm:w-auto sm:min-w-28"
              >
                <SelectValue placeholder="All engines" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All engines</SelectItem>
                {engines.map((engine) => (
                  <SelectItem key={engine} value={engine}>
                    {engine}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      </form>
      {chips.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2 px-4">
          {chips.map((chip) => (
            <Link
              key={chip.key}
              to={chip.href}
              className="inline-flex min-h-11 items-center gap-2 rounded-full bg-secondary px-3 text-[13px] text-secondary-foreground"
            >
              {chip.label}
              <span aria-hidden="true">×</span>
              <span className="sr-only">Remove {chip.key} filter</span>
            </Link>
          ))}
          <Link
            to={rollFeedHref({ view: filters.view })}
            className="inline-flex min-h-11 items-center text-[13px] underline"
          >
            Clear
          </Link>
        </div>
      ) : null}
      <div className="flex min-w-0 flex-col gap-4 px-3 pb-6 sm:px-4">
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
          <div className="flex max-w-md flex-col items-start gap-3 py-8">
            <h2 className="text-base font-medium">{empty.title}</h2>
            <p className="text-muted-foreground text-[13px]">{empty.body}</p>
            {empty.action ? (
              <Button asChild variant="outline" className="min-h-11">
                <Link to={empty.action.href}>{empty.action.label}</Link>
              </Button>
            ) : null}
          </div>
        ) : null}
        {!loading && page.rolls.length > 0 ? (
          <JustifiedGrid>
            {page.rolls.map((roll) => (
              <JustifiedItem key={roll.id} ratio={roll.canvasWidth / roll.canvasHeight}>
                <RollArt
                  roll={roll}
                  href={`/rolls/${roll.id}?from=${encodeURIComponent(here)}`}
                  starred={stars[roll.id] ?? roll.starred}
                  pending={pending[roll.id] ?? false}
                  exportError={exportErrors[roll.id]}
                  thumbnailSrc={thumbnailSrc}
                  onStar={(starred) => void onStar(roll, starred)}
                  onExport={(kind) => void onExport(roll, kind, '')}
                  onCopy={() => void onCopy(roll)}
                />
              </JustifiedItem>
            ))}
          </JustifiedGrid>
        ) : null}
        {!loading && (filters.cursor || page.nextCursor) ? (
          <div className="flex gap-3">
            {filters.cursor ? (
              <Button asChild variant="outline" className="min-h-11">
                <Link to={rollFeedHref({ ...filters, cursor: filters.prev, prev: '' })}>Newer</Link>
              </Button>
            ) : null}
            {page.nextCursor ? (
              <Button asChild variant="outline" className="min-h-11">
                <Link to={rollFeedHref({ ...filters, prev: filters.cursor, cursor: page.nextCursor })}>
                  Older rolls
                </Link>
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
