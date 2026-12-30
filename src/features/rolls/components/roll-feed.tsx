import {
  ROLLS_PATH,
  type RollFeedItem,
  type RollFeedPage,
  rollDownloadName,
  rollFeedHref,
  STARRED_ROLLS_PATH
} from '@shared/rolls/feed';
import { SearchIcon } from 'lucide-react';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useNavigation, useRevalidator } from 'react-router';
import { AppHeaderActions, AppHeaderTitle } from '@/components/layout/app-panels';
import { Button } from '@/components/ui/button';
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger
} from '@/components/ui/drawer';
import { FieldRow } from '@/components/ui/field-row';
import { Input } from '@/components/ui/input';
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger
} from '@/components/ui/popover';
import { PageTitle } from '@/components/ui/section-header';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { ExportReadySheet } from '@/features/export/export-ready-sheet';
import { type ReadyExport, saveExportBlob } from '@/features/export/share-export';
import { useIsMobile } from '@/hooks/use-mobile';
import { redirectIfSignedOut } from '@/lib/sign-in';
import { JustifiedGrid, JustifiedItem } from './justified-grid';
import { RollArt } from './roll-art';
import { RollCanvas } from './roll-canvas';
import { RollViewer } from './roll-viewer';

async function readError(response: Response): Promise<string> {
  const payload = (await response.json().catch(() => null)) as { message?: unknown } | null;
  return typeof payload?.message === 'string' ? payload.message : 'Request failed.';
}

const modeKey = 'canvas-sketch-vibe:rolls-mode';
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
      action: { href: rollFeedHref({ starred: page.filters.starred }), label: 'Clear filters' }
    };
  }
  if (page.filters.starred) {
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

export function RollFeed({
  page,
  thumbnailSrc,
  phone
}: {
  page: RollFeedPage;
  thumbnailSrc?: string;
  /** Stories pin the phone chrome; production follows the viewport. */
  phone?: boolean;
}) {
  const [mode, setMode] = useState<'grid' | 'canvas'>('grid');
  useEffect(() => {
    try {
      if (window.localStorage.getItem(modeKey) === 'canvas') setMode('canvas');
    } catch {
      // Storage can be disabled.
    }
  }, []);
  const navigation = useNavigation();
  const revalidator = useRevalidator();
  const navigate = useNavigate();
  const isMobile = useIsMobile();
  const phoneSheet = phone ?? isMobile;
  const loading = navigation.state === 'loading' || revalidator.state === 'loading';
  const [stars, setStars] = useState<Record<string, boolean>>({});
  const [pending, setPending] = useState<Record<string, boolean>>({});
  const [exportErrors, setExportErrors] = useState<Record<string, string>>({});
  const [exportReady, setExportReady] = useState<ReadyExport | null>(null);
  const [status, setStatus] = useState('');
  const [viewing, setViewing] = useState<string | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [searchValue, setSearchValue] = useState(page.filters.q);
  const [recipeValue, setRecipeValue] = useState(page.filters.recipe);
  const [engineValue, setEngineValue] = useState(page.filters.engine);
  const formRef = useRef<HTMLFormElement>(null);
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
    setSearchValue(filters.q);
    setRecipeValue(filters.recipe);
    setEngineValue(filters.engine);
  }, [filters.q, filters.recipe, filters.engine]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (viewing !== null || event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey) return;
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
      setFiltersOpen(true);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [viewing]);

  function applyFilters(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    setFiltersOpen(false);
    navigate(
      rollFeedHref({
        rejected: filters.rejected,
        starred: filters.starred,
        q: searchValue.trim(),
        recipe: recipeValue,
        engine: engineValue
      })
    );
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
      if (redirectIfSignedOut(response)) return;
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
    if (redirectIfSignedOut(response)) return;
    if (!response.ok) {
      const message = await readError(response);
      setExportErrors((current) => ({ ...current, [roll.id]: message }));
      return;
    }
    const outcome = await saveExportBlob(await response.blob(), {
      filename: rollDownloadName(roll.recipe, roll.seed, kind),
      title: roll.recipe
    });
    if (outcome.kind === 'ready') setExportReady(outcome);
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

  const cards = page.rolls.map((roll) => {
    const art = (
      <RollArt
        key={roll.id}
        roll={roll}
        href={`/rolls/${roll.id}?from=${encodeURIComponent(here)}`}
        starred={stars[roll.id] ?? roll.starred}
        pending={pending[roll.id] ?? false}
        exportError={exportErrors[roll.id]}
        thumbnailSrc={thumbnailSrc}
        onStar={(starred) => void onStar(roll, starred)}
        onExport={(kind) => void onExport(roll, kind, '')}
        onCopy={() => void onCopy(roll)}
        onExpand={setViewing}
      />
    );
    const ratio = roll.canvasWidth / roll.canvasHeight;
    return mode === 'canvas' ? (
      <li key={roll.id} className="w-full" style={{ aspectRatio: ratio }}>
        {art}
      </li>
    ) : (
      <JustifiedItem key={roll.id} ratio={ratio}>
        {art}
      </JustifiedItem>
    );
  });
  const searchTrigger = (
    <Button
      type="button"
      variant="ghost"
      aria-label={
        chips.length > 0 ? `Search and filter rolls, ${chips.length} active` : 'Search and filter rolls'
      }
      className="text-muted-foreground hover:text-foreground min-h-11 px-2 sm:min-h-9"
    >
      <SearchIcon />
      <span className="hidden sm:inline">Search</span>
      {chips.length > 0 ? <span aria-hidden="true" className="bg-primary size-1.5 rounded-full" /> : null}
    </Button>
  );

  const filterFields = (
    <div className="grid gap-3">
      <FieldRow label="Search" htmlFor="roll-search">
        <Input
          ref={searchRef}
          id="roll-search"
          density="touch"
          value={searchValue}
          onChange={(event) => setSearchValue(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== 'Enter') return;
            event.preventDefault();
            applyFilters();
          }}
          placeholder="Name, seed, or id"
        />
      </FieldRow>
      <FieldRow label="Recipe" htmlFor="roll-recipe-filter">
        <Select
          value={recipeValue || 'all'}
          onValueChange={(value) => setRecipeValue(value === 'all' ? '' : value)}
        >
          <SelectTrigger
            type="button"
            id="roll-recipe-filter"
            aria-label="Recipe"
            size="touch"
            className="w-full text-base"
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
      </FieldRow>
      <FieldRow label="Engine" htmlFor="roll-engine-filter">
        <Select
          value={engineValue || 'all'}
          onValueChange={(value) => setEngineValue(value === 'all' ? '' : value)}
        >
          <SelectTrigger
            type="button"
            id="roll-engine-filter"
            aria-label="Engine"
            size="touch"
            className="w-full text-base"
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
      </FieldRow>
      <div className="flex items-center justify-between gap-2 pt-0.5">
        <Button asChild variant="ghost" size="sm" className="text-muted-foreground">
          <Link to={rollFeedHref({ starred: filters.starred })} onClick={() => setFiltersOpen(false)}>
            Clear
          </Link>
        </Button>
        <Button type="button" size="comfortable" onClick={() => formRef.current?.requestSubmit()}>
          Apply
        </Button>
      </div>
    </div>
  );

  const searchControls = phoneSheet ? (
    <Drawer open={filtersOpen} onOpenChange={setFiltersOpen}>
      <DrawerTrigger asChild>{searchTrigger}</DrawerTrigger>
      <DrawerContent className="max-h-[85dvh]">
        <DrawerHeader>
          <DrawerTitle>Find rolls</DrawerTitle>
          <DrawerDescription>Search by name, seed, or id, then narrow by recipe or engine.</DrawerDescription>
        </DrawerHeader>
        <div
          data-scroll-region="search"
          className="min-h-0 flex-1 overflow-y-auto px-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))]"
        >
          {filterFields}
        </div>
      </DrawerContent>
    </Drawer>
  ) : (
    <Popover open={filtersOpen} onOpenChange={setFiltersOpen}>
      <PopoverTrigger asChild>{searchTrigger}</PopoverTrigger>
      <PopoverContent
        align="end"
        aria-label="Find rolls"
        className="w-[min(20rem,calc(100vw-1.5rem))]"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          searchRef.current?.focus();
        }}
      >
        <PopoverHeader>
          <PopoverTitle>Find rolls</PopoverTitle>
          <PopoverDescription>
            Search by name, seed, or id, then narrow by recipe or engine.
          </PopoverDescription>
        </PopoverHeader>
        {filterFields}
      </PopoverContent>
    </Popover>
  );

  return (
    <div className="library-page gap-4">
      <AppHeaderTitle>
        <PageTitle>{filters.starred ? 'Starred' : 'Recent'}</PageTitle>
      </AppHeaderTitle>
      <AppHeaderActions>
        {!filters.starred && (
          <Button asChild variant={filters.rejected ? 'secondary' : 'outline'} className="min-h-11">
            <Link
              aria-pressed={!!filters.rejected}
              to={rollFeedHref({ ...filters, rejected: !filters.rejected, cursor: '', prev: '' })}
            >
              Show rejected
            </Link>
          </Button>
        )}
        {searchControls}
      </AppHeaderActions>
      <div className="flex justify-end">
        <div className="flex rounded-lg bg-muted p-1">
          {(['grid', 'canvas'] as const).map((value) => (
            <Button
              key={value}
              type="button"
              variant={mode === value ? 'outline' : 'ghost'}
              className="min-h-11 min-w-11"
              aria-pressed={mode === value}
              onClick={() => {
                setMode(value);
                try {
                  window.localStorage.setItem(modeKey, value);
                } catch {
                  // Keep the choice in memory when storage is unavailable.
                }
              }}
            >
              {value === 'grid' ? 'Grid' : 'Canvas'}
            </Button>
          ))}
        </div>
      </div>
      <form
        ref={formRef}
        method="get"
        action={filters.starred ? STARRED_ROLLS_PATH : ROLLS_PATH}
        onSubmit={applyFilters}
      >
        <noscript>
          <div className="flex flex-wrap items-end gap-2 px-4 py-2">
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
        <input type="hidden" name="recipe" defaultValue={filters.recipe} />
        <input type="hidden" name="engine" defaultValue={filters.engine} />
      </form>
      {chips.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5">
          {chips.map((chip) => (
            <Link
              key={chip.key}
              to={chip.href}
              aria-label={`Remove ${chip.label} ${chip.key} filter`}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-hairline bg-surface-sunken px-3 text-xs text-label hover:text-foreground"
            >
              {chip.label}
              <span aria-hidden="true">×</span>
            </Link>
          ))}
          <Link
            to={rollFeedHref({ starred: filters.starred })}
            className="text-muted-foreground hover:text-foreground inline-flex min-h-11 items-center px-1.5 text-xs underline"
          >
            Clear
          </Link>
        </div>
      ) : null}
      <div className="flex min-w-0 flex-col gap-4">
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
          mode === 'canvas' ? (
            <RollCanvas key={here} count={page.rolls.length}>
              {cards}
            </RollCanvas>
          ) : (
            <JustifiedGrid>{cards}</JustifiedGrid>
          )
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
      <RollViewer
        rolls={thumbnailSrc ? page.rolls.map((roll) => ({ ...roll, artSrc: thumbnailSrc })) : page.rolls}
        openId={viewing}
        onOpenChange={setViewing}
      />
      <ExportReadySheet
        ready={exportReady}
        onOpenChange={(open) => {
          if (!open) setExportReady(null);
        }}
      />
    </div>
  );
}
