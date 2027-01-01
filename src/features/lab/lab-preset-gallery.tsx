import { ENGINE_VERSION } from '@canvas-sketch-vibe/triangle-core';
import type { LabPresetOption } from '@shared/rolls/lab';
import { ImageOff, Search, X } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Button } from '@/components/ui/button';
import { Dialog, DialogClose, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { IconButton } from '@/components/ui/icon-button';
import { Input } from '@/components/ui/input';
import { PreviewLoading } from '@/components/ui/preview-loading';
import type { RecipeDraft } from './lab-draft';
import { type GalleryPreset, galleryPreset, matchesPreset, presetGroups } from './lab-preset-catalog';
import { useLabPreview } from './use-lab-preview';

const fixtureDirectory = '../../../packages/triangle-core/fixtures/recipes/v1';
const recipes = import.meta.glob<RecipeDraft>('../../../packages/triangle-core/fixtures/recipes/v1/*.json', {
  import: 'default'
});
const thumbnailSeed = 'lab-preset-gallery';
const filters = ['Featured', ...presetGroups] as const;

function PresetThumbnail({ name }: { name: string }) {
  const container = useRef<HTMLDivElement>(null);
  const [recipe, setRecipe] = useState<RecipeDraft | null>(null);
  const [failed, setFailed] = useState(false);
  const { svg, rasterSrc, error } = useLabPreview(recipe, thumbnailSeed, ENGINE_VERSION);
  const imageSrc = rasterSrc ?? (svg ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}` : null);

  useEffect(() => {
    const node = container.current;
    const load = recipes[`${fixtureDirectory}/${name}.json`];
    if (!node || !load) return;
    let active = true;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return;
      observer.disconnect();
      void load()
        .then((loaded) => {
          if (active) setRecipe(loaded);
        })
        .catch(() => {
          if (active) setFailed(true);
        });
    });
    observer.observe(node);
    return () => {
      active = false;
      observer.disconnect();
    };
  }, [name]);

  return (
    <div
      ref={container}
      className="relative grid aspect-[3/2] place-items-center overflow-hidden bg-muted/50"
    >
      {imageSrc && !failed ? (
        <img
          onError={() => setFailed(true)}
          alt=""
          src={imageSrc}
          className="size-full min-h-0 object-contain"
          decoding="async"
        />
      ) : failed || error || !recipes[`${fixtureDirectory}/${name}.json`] ? (
        <div className="flex items-center gap-2 text-muted-foreground text-xs">
          <ImageOff aria-hidden="true" className="size-4" />
          Preview unavailable
        </div>
      ) : (
        <PreviewLoading />
      )}
    </div>
  );
}

function PresetGrid({ presets, onChoose }: { presets: GalleryPreset[]; onChoose?: () => void }) {
  const [params] = useSearchParams();
  return (
    <ul className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {presets.map((preset) => (
        <li key={preset.name} className="min-w-0">
          <Link
            to={`/lab?preset=${encodeURIComponent(preset.name)}`}
            aria-label={preset.title}
            aria-current={params.get('preset') === preset.name ? 'true' : undefined}
            className="block h-full min-h-11 overflow-hidden rounded-xl border bg-card aria-current:ring-2 aria-current:ring-inset aria-current:ring-ring outline-none hover:border-ring/70 focus-visible:ring-2 focus-visible:ring-ring"
            onClick={onChoose}
          >
            <PresetThumbnail name={preset.name} />
            <div className="p-3">
              <p className="font-medium text-sm">{preset.title}</p>
              {preset.description ? (
                <p className="mt-1 line-clamp-2 text-muted-foreground text-xs">{preset.description}</p>
              ) : null}
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function LabPresetGallery({
  presets,
  onChoose
}: {
  presets: LabPresetOption[];
  onChoose?: () => void;
}) {
  const [filter, setFilter] = useState<(typeof filters)[number]>('Featured');
  const [query, setQuery] = useState('');
  const searchId = useId();
  const catalog = presets.map(galleryPreset);
  const [params] = useSearchParams();
  const selected = catalog.find((item) => item.name === params.get('preset'));
  const searching = query.trim() !== '';
  const results = searching ? catalog.filter((preset) => matchesPreset(preset, query)) : catalog;
  const visible =
    filter === 'Featured'
      ? results
          .filter((preset) => preset.featured !== undefined)
          .sort((a, b) => (a.featured ?? 0) - (b.featured ?? 0))
      : results.filter((preset) => preset.group === filter);

  return (
    <div className="flex min-w-0 flex-col gap-3">
      {selected ? <p className="text-muted-foreground text-sm">Selected preset: {selected.title}</p> : null}
      <label htmlFor={searchId} className="relative block">
        <span className="sr-only">Search presets</span>
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute top-3.5 left-3 size-4 text-muted-foreground"
        />
        <Input
          id={searchId}
          type="search"
          placeholder="Search presets"
          className="min-h-11 pl-9"
          value={query}
          onChange={(event) => setQuery(event.currentTarget.value)}
        />
      </label>
      <fieldset className="flex min-w-0 flex-wrap gap-1.5">
        <legend className="sr-only">Preset categories</legend>
        {filters.map((item) => (
          <Button
            key={item}
            type="button"
            variant={!searching && item === filter ? 'default' : 'outline'}
            aria-pressed={!searching && item === filter}
            className="min-h-11 rounded-full"
            onClick={() => {
              setQuery('');
              setFilter(item);
            }}
          >
            {item}
          </Button>
        ))}
      </fieldset>
      {searching ? (
        results.length > 0 ? (
          presetGroups.map((group) => {
            const matches = results.filter((preset) => preset.group === group);
            return matches.length ? (
              <section key={group} aria-label={group} className="pb-2">
                <h3 className="mb-2 font-medium text-sm">{group}</h3>
                <PresetGrid presets={matches} onChoose={onChoose} />
              </section>
            ) : null;
          })
        ) : (
          <p role="status" className="text-muted-foreground text-sm">
            No presets match your search.
          </p>
        )
      ) : visible.length ? (
        <PresetGrid presets={visible} onChoose={onChoose} />
      ) : (
        <p role="status" className="text-muted-foreground text-sm">
          No presets in this category.
        </p>
      )}
    </div>
  );
}

/** Controlled presets dialog. Callers own the open trigger (header button or More menu). */
export function LabPresetDialog({
  presets,
  open,
  onOpenChange
}: {
  presets: LabPresetOption[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-h-[85svh] overflow-y-auto sm:max-w-3xl"
        aria-describedby={undefined}
        showCloseButton={false}
      >
        <DialogTitle className="pr-10">Presets</DialogTitle>
        <LabPresetGallery presets={presets} onChoose={() => onOpenChange(false)} />
        <DialogClose asChild>
          <IconButton
            type="button"
            variant="ghost"
            size="icon"
            className="absolute top-1 right-1 size-11"
            label="Close presets"
          >
            <X aria-hidden="true" />
          </IconButton>
        </DialogClose>
      </DialogContent>
    </Dialog>
  );
}
