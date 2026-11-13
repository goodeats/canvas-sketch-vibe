import { type RollFeedItem, rollDownloadName } from '@shared/rolls/feed';
import { ChevronDownIcon, Ellipsis, Star } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Popover, PopoverAnchor, PopoverContent } from '@/components/ui/popover';
import { cn } from '@/lib/utils';
import { formatCreated, rollTransitionName } from './roll-time';

async function readError(response: Response): Promise<string> {
  const payload = (await response.json().catch(() => null)) as { message?: unknown } | null;
  return typeof payload?.message === 'string' ? payload.message : 'Request failed.';
}

export function RollDetail({ roll, backHref }: { roll: RollFeedItem; backHref: string }) {
  const navigate = useNavigate();
  const [starred, setStarred] = useState(roll.starred);
  const [pending, setPending] = useState(false);
  const [status, setStatus] = useState('');
  const [width, setWidth] = useState('');
  const [exportError, setExportError] = useState('');
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [mobileWidthOpen, setMobileWidthOpen] = useState(false);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      const target = event.target;
      if (target instanceof HTMLElement) {
        const tag = target.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || target.isContentEditable) return;
      }
      navigate(backHref);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [backHref, navigate]);

  async function onStar() {
    const previous = starred;
    const next = !starred;
    setPending(true);
    setStarred(next);
    try {
      const response = await fetch(`/api/rolls/${roll.id}/star`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({ starred: next })
      });
      if (!response.ok) throw new Error(await readError(response));
      setStatus(next ? `Starred ${roll.recipe}.` : `Removed the star from ${roll.recipe}.`);
    } catch (error) {
      setStarred(previous);
      setStatus(error instanceof Error ? error.message : 'Could not update the star.');
    } finally {
      setPending(false);
    }
  }

  async function onExport(kind: 'png' | 'svg') {
    setExportError('');
    const params = width.trim() ? `?width=${encodeURIComponent(width.trim())}` : '';
    const response = await fetch(`/api/rolls/${roll.id}.${kind}${params}`);
    if (!response.ok) {
      setExportError(await readError(response));
      return;
    }
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = rollDownloadName(roll.recipe, roll.seed, kind);
    anchor.click();
    URL.revokeObjectURL(url);
  }

  async function copyId() {
    try {
      await navigator.clipboard.writeText(roll.id);
      setStatus(`Copied roll id ${roll.id}.`);
    } catch {
      setStatus('Could not copy the roll id.');
    }
  }

  const errorCopy = exportError ? `${exportError} The original PNG is still available with no width.` : '';

  return (
    <div className="flex min-h-full flex-1 flex-col lg:min-h-[calc(100svh-1rem)] lg:flex-row">
      <div className="relative flex min-h-[50svh] flex-1 items-center justify-center bg-mat p-4 lg:min-h-0 lg:p-8">
        <Button asChild variant="ghost" className="absolute top-3 left-3 z-10 min-h-11">
          <Link to={backHref} aria-label="Back to Rolls">
            ← Rolls
          </Link>
        </Button>
        {failed ? (
          <p className="text-muted-foreground px-4 py-16 text-center">Preview unavailable for this roll.</p>
        ) : (
          <img
            src={`/api/rolls/${roll.id}.png`}
            alt={`${roll.recipe}, seed ${roll.seed}`}
            width={roll.canvasWidth}
            height={roll.canvasHeight}
            className={cn(
              'roll-vt h-auto max-h-[calc(100svh-7rem)] max-w-full object-contain',
              loaded ? 'opacity-100' : 'opacity-0'
            )}
            style={
              {
                '--vt': rollTransitionName(roll.id),
                aspectRatio: `${roll.canvasWidth} / ${roll.canvasHeight}`,
                width: `min(100%, calc((100svh - 7rem) * ${roll.canvasWidth} / ${roll.canvasHeight}))`,
                transition: 'opacity var(--dur-image) var(--ease-out)'
              } as React.CSSProperties
            }
            ref={(image) => {
              if (image?.complete && image.naturalWidth > 0) setLoaded(true);
            }}
            onLoad={() => setLoaded(true)}
            onError={() => setFailed(true)}
          />
        )}
      </div>
      <aside className="flex w-full flex-col gap-6 p-6 pb-28 lg:w-[360px] lg:shrink-0 lg:overflow-y-auto lg:border-l lg:pb-6">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-[32px] leading-none font-semibold tracking-tight">{roll.recipe}</h1>
            <p className="text-muted-foreground mt-2 font-mono text-xs tabular-nums">
              rev {roll.revision} · {roll.seed}
            </p>
          </div>
          <Button
            type="button"
            variant={starred ? 'secondary' : 'outline'}
            className="hidden min-h-11 shrink-0 lg:inline-flex"
            aria-pressed={starred}
            aria-label={starred ? `Starred ${roll.recipe}` : `Star ${roll.recipe}`}
            disabled={pending}
            onClick={() => void onStar()}
          >
            <Star className={starred ? 'fill-current' : undefined} />
            {starred ? 'Starred' : 'Star'}
          </Button>
        </div>
        <p role="status" className="sr-only">
          {status}
        </p>
        <div className="hidden flex-col gap-3 lg:flex">
          <DownloadSplit
            onExport={(kind) => void onExport(kind)}
            width={width}
            setWidth={setWidth}
            errorCopy={errorCopy}
            inputId="export-width"
          />
          <Button asChild variant="outline" className="min-h-11">
            <Link to={`/lab?rollId=${encodeURIComponent(roll.id)}`}>Open in Lab</Link>
          </Button>
          {errorCopy ? (
            <p className="text-destructive text-sm" role="alert">
              {errorCopy}
            </p>
          ) : null}
        </div>
        <dl className="grid grid-cols-1 gap-4 text-sm">
          <div>
            <dt className="text-muted-foreground text-xs">Engine</dt>
            <dd className="font-mono text-[13px] tabular-nums">{roll.engineVersion}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground text-xs">Created</dt>
            <dd>
              <time dateTime={roll.createdAt} title={roll.createdAt}>
                {formatCreated(roll.createdAt)}
              </time>
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground text-xs">Triangles</dt>
            <dd className="font-mono text-[13px] tabular-nums">{roll.itemCount}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground text-xs">Stored PNG</dt>
            <dd className="font-mono text-[13px] tabular-nums">{roll.pngWidth}px wide</dd>
          </div>
          <div>
            <dt className="flex items-center justify-between gap-2 text-muted-foreground text-xs">
              <span>Roll id</span>
              <Button
                type="button"
                variant="ghost"
                className="min-h-11 shrink-0"
                onClick={() => void copyId()}
              >
                Copy
              </Button>
            </dt>
            <dd>
              <code className="block font-mono text-xs break-all tabular-nums">{roll.id}</code>
            </dd>
          </div>
        </dl>
        <section className="rounded-lg border bg-card p-4">
          <h2 className="text-sm font-medium">Thread</h2>
          <p className="text-muted-foreground mt-1 text-[13px]">This roll starts a thread…</p>
        </section>
        {errorCopy ? (
          <p className="text-destructive text-sm lg:hidden" role="alert">
            {errorCopy}
          </p>
        ) : null}
      </aside>
      <div
        className="fixed inset-x-0 bottom-0 z-30 flex items-center gap-2 border-t bg-background/80 px-3 py-2 backdrop-blur lg:hidden"
        style={{ paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom))' }}
      >
        <Button
          type="button"
          variant={starred ? 'secondary' : 'outline'}
          className="min-h-11 min-w-11"
          aria-pressed={starred}
          aria-label={starred ? `Unstar ${roll.recipe}` : `Star ${roll.recipe}`}
          disabled={pending}
          onClick={() => void onStar()}
        >
          <Star className={starred ? 'fill-current' : undefined} />
        </Button>
        <Button type="button" className="min-h-11 flex-1" onClick={() => void onExport('png')}>
          Download
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button type="button" variant="outline" className="size-11" aria-label="More actions">
              <Ellipsis />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem className="min-h-11" onSelect={() => void onExport('svg')}>
              SVG
            </DropdownMenuItem>
            <DropdownMenuItem className="min-h-11" onSelect={() => setMobileWidthOpen(true)}>
              Custom width…
            </DropdownMenuItem>
            <DropdownMenuItem asChild className="min-h-11">
              <Link to={`/lab?rollId=${encodeURIComponent(roll.id)}`}>Open in Lab</Link>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <Popover open={mobileWidthOpen} onOpenChange={setMobileWidthOpen}>
          <PopoverAnchor className="absolute" />
          <PopoverContent align="end" className="w-72">
            <WidthFields
              id="export-width-mobile"
              width={width}
              setWidth={setWidth}
              errorCopy={errorCopy}
              onExport={(kind) => void onExport(kind)}
            />
          </PopoverContent>
        </Popover>
      </div>
    </div>
  );
}

function DownloadSplit({
  onExport,
  width,
  setWidth,
  errorCopy,
  inputId
}: {
  onExport: (kind: 'png' | 'svg') => void;
  width: string;
  setWidth: (width: string) => void;
  errorCopy: string;
  inputId: string;
}) {
  const [widthOpen, setWidthOpen] = useState(false);
  return (
    <Popover open={widthOpen} onOpenChange={setWidthOpen}>
      <PopoverAnchor asChild>
        <div className="flex">
          <Button type="button" className="min-h-11 flex-1 rounded-r-none" onClick={() => onExport('png')}>
            PNG
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                className="min-h-11 rounded-l-none border-l border-primary-foreground/20 px-2"
                aria-label="More download options"
              >
                <ChevronDownIcon />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem className="min-h-11" onSelect={() => onExport('svg')}>
                SVG
              </DropdownMenuItem>
              <DropdownMenuItem className="min-h-11" onSelect={() => setWidthOpen(true)}>
                Custom width…
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </PopoverAnchor>
      <PopoverContent align="end" className="w-72">
        <WidthFields
          id={inputId}
          width={width}
          setWidth={setWidth}
          errorCopy={errorCopy}
          onExport={onExport}
        />
      </PopoverContent>
    </Popover>
  );
}

function WidthFields({
  id,
  width,
  setWidth,
  errorCopy,
  onExport
}: {
  id: string;
  width: string;
  setWidth: (width: string) => void;
  errorCopy: string;
  onExport: (kind: 'png' | 'svg') => void;
}) {
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        onExport('png');
      }}
    >
      <label htmlFor={id} className="flex flex-col gap-1 text-sm">
        Width
        <Input
          id={id}
          value={width}
          inputMode="numeric"
          placeholder="Original"
          className="h-11"
          onChange={(event) => setWidth(event.target.value)}
        />
      </label>
      <div className="flex gap-2">
        <Button type="submit" className="min-h-11 flex-1">
          Download PNG
        </Button>
        <Button type="button" variant="outline" className="min-h-11" onClick={() => onExport('svg')}>
          Download SVG
        </Button>
      </div>
      {errorCopy ? (
        <p className="text-destructive text-sm" role="alert">
          {errorCopy}
        </p>
      ) : null}
    </form>
  );
}
