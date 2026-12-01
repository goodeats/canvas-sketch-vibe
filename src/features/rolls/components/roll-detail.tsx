import { usePostHog } from '@posthog/react';
import { type RollFeedItem, rollDownloadName } from '@shared/rolls/feed';
import { PRINT_PRESETS, printExportSuffix, resolvePrintSize } from '@shared/rolls/print';
import type { ShareListItem } from '@shared/rolls/shares';
import type { RollThread } from '@shared/rolls/thread';
import { ChevronDownIcon, Ellipsis, Play, Star, X } from 'lucide-react';
import { type CSSProperties, createContext, type ReactNode, useContext, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Popover, PopoverAnchor, PopoverContent } from '@/components/ui/popover';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { RollShareControls } from './roll-share-controls';
import { emptyThread, RerollButton, RollThread as RollThreadPanel } from './roll-thread';
import { formatCreated, rollTransitionName } from './roll-time';

async function readError(response: Response): Promise<string> {
  const payload = (await response.json().catch(() => null)) as { message?: unknown } | null;
  return typeof payload?.message === 'string' ? payload.message : 'Request failed.';
}

type RollDetailState = {
  roll: RollFeedItem;
  thread: RollThread;
  currentEngine: string;
  backHref: string;
  starred: boolean;
  pending: boolean;
  rerolling: boolean;
  status: string;
  width: string;
  setWidth: (width: string) => void;
  printSize: string;
  setPrintSize: (size: string) => void;
  printBleed: boolean;
  setPrintBleed: (bleed: boolean) => void;
  printCropMarks: boolean;
  setPrintCropMarks: (cropMarks: boolean) => void;
  exportError: string;
  failed: boolean;
  loaded: boolean;
  setLoaded: (loaded: boolean) => void;
  setFailed: (failed: boolean) => void;
  mobileWidthOpen: boolean;
  setMobileWidthOpen: (open: boolean) => void;
  artSrc: string;
  fullscreen: boolean;
  setFullscreen: (open: boolean) => void;
  onStar: () => void;
  onReroll: (rollId: string, engine: 'same' | 'current') => void;
  onExport: (kind: 'png' | 'svg') => void;
  copyId: () => void;
  errorCopy: string;
};

const RollDetailContext = createContext<RollDetailState | null>(null);

function useRollDetail() {
  const value = useContext(RollDetailContext);
  if (!value) throw new Error('Roll detail parts must render inside RollDetailProvider.');
  return value;
}

export function RollDetailProvider({
  roll,
  thread,
  currentEngine,
  backHref,
  artSrc,
  defaultFullscreen = false,
  children
}: {
  roll: RollFeedItem;
  thread?: RollThread;
  currentEngine: string;
  backHref: string;
  /** Storybook and tests pass a data URL; the real route reads the PNG endpoint. */
  artSrc?: string;
  defaultFullscreen?: boolean;
  children: ReactNode;
}) {
  const posthog = usePostHog();
  const navigate = useNavigate();
  const [starred, setStarred] = useState(roll.starred);
  const [pending, setPending] = useState(false);
  const [rerolling, setRerolling] = useState(false);
  const [status, setStatus] = useState('');
  const [width, setWidth] = useState('');
  const [printSize, setPrintSize] = useState('');
  const [printBleed, setPrintBleed] = useState(false);
  const [printCropMarks, setPrintCropMarks] = useState(false);
  const [exportError, setExportError] = useState('');
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [mobileWidthOpen, setMobileWidthOpen] = useState(false);
  const [fullscreen, setFullscreen] = useState(defaultFullscreen);
  const imageSrc = artSrc ?? `/api/rolls/${roll.id}.png`;

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key !== 'Escape' || event.defaultPrevented || fullscreen) return;
      const target = event.target;
      if (target instanceof HTMLElement) {
        const tag = target.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || target.isContentEditable) return;
      }
      navigate(backHref);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [backHref, navigate, fullscreen]);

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
      posthog.capture('roll_star_updated', { starred: next });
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
    const params = new URLSearchParams();
    let suffix: string | undefined;
    if (printSize) {
      params.set('size', printSize);
      if (printBleed) params.set('bleed', '1');
      if (printCropMarks) params.set('crop', '1');
      try {
        suffix = printExportSuffix(
          resolvePrintSize(printSize, {
            dpi: 300,
            bleed: printBleed,
            cropMarks: printCropMarks
          })
        );
      } catch {
        suffix = printSize;
      }
    } else if (width.trim()) {
      params.set('width', width.trim());
    }
    const query = params.toString();
    const response = await fetch(`/api/rolls/${roll.id}.${kind}${query ? `?${query}` : ''}`);
    if (!response.ok) {
      setExportError(await readError(response));
      return;
    }
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = rollDownloadName(roll.recipe, roll.seed, kind, suffix);
    anchor.click();
    posthog.capture('roll_exported', {
      export_format: kind,
      has_print_settings: Boolean(printSize),
      has_custom_width: Boolean(width.trim())
    });
    URL.revokeObjectURL(url);
  }

  async function onReroll(rollId: string, engine: 'same' | 'current') {
    setRerolling(true);
    setStatus('');
    try {
      const response = await fetch(`/api/rolls/${rollId}/reroll`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({ engine })
      });
      if (!response.ok) throw new Error(await readError(response));
      const payload = (await response.json()) as { roll?: { id?: unknown } };
      const id = payload.roll?.id;
      if (typeof id !== 'string' || id.length === 0) throw new Error('Re-roll did not return a roll.');
      posthog.capture('roll_rerolled', { engine_selection: engine });
      navigate(`/rolls/${id}${window.location.search}`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Could not re-roll.');
    } finally {
      setRerolling(false);
    }
  }

  async function copyId() {
    try {
      await navigator.clipboard.writeText(roll.id);
      setStatus(`Copied roll id ${roll.id}.`);
    } catch {
      setStatus('Could not copy the roll id.');
    }
  }

  const errorCopy = exportError
    ? `${exportError} The original PNG is still available with no width or print size.`
    : '';

  return (
    <RollDetailContext.Provider
      value={{
        roll,
        thread: thread ?? emptyThread(roll),
        currentEngine,
        backHref,
        starred,
        pending,
        rerolling,
        status,
        width,
        setWidth,
        printSize,
        setPrintSize,
        printBleed,
        setPrintBleed,
        printCropMarks,
        setPrintCropMarks,
        exportError,
        failed,
        loaded,
        setLoaded,
        setFailed,
        mobileWidthOpen,
        setMobileWidthOpen,
        artSrc: imageSrc,
        fullscreen,
        setFullscreen,
        onStar: () => void onStar(),
        onReroll: (rollId, engine) => void onReroll(rollId, engine),
        onExport: (kind) => void onExport(kind),
        copyId: () => void copyId(),
        errorCopy
      }}
    >
      {children}
      <RollDetailFullscreen />
    </RollDetailContext.Provider>
  );
}

function RollDetailFullscreen() {
  const detail = useRollDetail();
  const { roll } = detail;
  const label = `${roll.recipe}, seed ${roll.seed}`;
  return (
    <Dialog open={detail.fullscreen} onOpenChange={detail.setFullscreen}>
      <DialogContent
        showCloseButton={false}
        aria-describedby={undefined}
        className="top-0 left-0 grid h-svh w-screen max-w-none translate-x-0 translate-y-0 place-items-center gap-0 rounded-none bg-black p-0 ring-0 sm:max-w-none"
      >
        <DialogTitle className="sr-only">{label}</DialogTitle>
        <img
          src={detail.artSrc}
          alt={`${label}, fullscreen`}
          width={roll.canvasWidth}
          height={roll.canvasHeight}
          className="absolute inset-0 size-full object-contain"
        />
        <Button
          type="button"
          variant="ghost"
          className="absolute top-[calc(env(safe-area-inset-top,0px)+0.75rem)] right-3 min-h-11 min-w-11 text-white hover:bg-white/15 hover:text-white"
          aria-label="Exit fullscreen"
          onClick={() => detail.setFullscreen(false)}
        >
          <X />
        </Button>
      </DialogContent>
    </Dialog>
  );
}

export function RollDetailStage() {
  const detail = useRollDetail();
  const { roll } = detail;
  return (
    <div className="relative flex min-h-[50svh] flex-1 flex-col">
      <div className="relative flex min-h-[40svh] flex-1 items-center justify-center bg-mat p-4 lg:min-h-0 lg:p-8">
        <Button asChild variant="ghost" className="absolute top-3 left-3 z-10 min-h-11">
          <Link to={detail.backHref} aria-label="Back to Rolls">
            ← Rolls
          </Link>
        </Button>
        {detail.failed ? (
          <p className="text-muted-foreground px-4 py-16 text-center">Preview unavailable for this roll.</p>
        ) : (
          <button
            type="button"
            className="flex max-h-full max-w-full cursor-zoom-in items-center justify-center rounded-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            aria-label={`View ${roll.recipe} fullscreen`}
            onClick={() => detail.setFullscreen(true)}
          >
            <img
              src={detail.artSrc}
              alt={`${roll.recipe}, seed ${roll.seed}`}
              width={roll.canvasWidth}
              height={roll.canvasHeight}
              className={cn(
                'roll-vt h-auto max-h-[calc(100svh-var(--app-topbar,3rem)-var(--app-tabbar,0px)-4rem)] max-w-full object-contain',
                detail.loaded ? 'opacity-100' : 'opacity-0'
              )}
              style={
                {
                  '--vt': rollTransitionName(roll.id),
                  aspectRatio: `${roll.canvasWidth} / ${roll.canvasHeight}`,
                  width: `min(100%, calc((100svh - var(--app-topbar, 3rem) - var(--app-tabbar, 0px) - 4rem) * ${roll.canvasWidth} / ${roll.canvasHeight}))`,
                  transition: 'opacity var(--dur-image) var(--ease-out)'
                } as CSSProperties
              }
              ref={(image) => {
                if (image?.complete && image.naturalWidth > 0) detail.setLoaded(true);
              }}
              onLoad={() => detail.setLoaded(true)}
              onError={() => detail.setFailed(true)}
            />
          </button>
        )}
      </div>
      <div className="app-detail-title-inline min-w-0 px-4 pt-4 pb-[calc(4.5rem+var(--app-tabbar,0px))]">
        <h1 className="text-2xl font-semibold tracking-tight break-words">{roll.recipe}</h1>
        <p className="text-muted-foreground mt-2 font-mono text-xs break-all tabular-nums">
          rev {roll.revision} · {roll.seed}
        </p>
      </div>
      <div
        className="app-detail-actions fixed inset-x-0 z-30 flex flex-wrap items-center gap-2 border-t bg-background/80 px-3 py-2 backdrop-blur"
        style={{ bottom: 'var(--app-tabbar, 0px)' }}
      >
        <Button
          type="button"
          variant={detail.starred ? 'secondary' : 'outline'}
          className="min-h-11 min-w-11"
          aria-pressed={detail.starred}
          aria-label={detail.starred ? `Unstar ${roll.recipe}` : `Star ${roll.recipe}`}
          disabled={detail.pending}
          onClick={detail.onStar}
        >
          <Star className={detail.starred ? 'fill-current' : undefined} />
        </Button>
        <RerollButton
          engineVersion={roll.engineVersion}
          currentEngine={detail.currentEngine}
          disabled={detail.rerolling}
          onReroll={(engine) => detail.onReroll(roll.id, engine)}
        />
        <Button type="button" className="min-h-11 min-w-11 flex-1" onClick={() => detail.onExport('png')}>
          Download
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button type="button" variant="outline" className="size-11" aria-label="More actions">
              <Ellipsis />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem className="min-h-11" onSelect={() => detail.onExport('svg')}>
              SVG
            </DropdownMenuItem>
            <DropdownMenuItem className="min-h-11" onSelect={() => detail.setMobileWidthOpen(true)}>
              Size & print…
            </DropdownMenuItem>
            <DropdownMenuItem asChild className="min-h-11">
              <Link to={`/lab?rollId=${encodeURIComponent(roll.id)}`}>Open in Lab</Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild className="min-h-11">
              <Link to={`/lab?rollId=${encodeURIComponent(roll.id)}&flipbook=1`}>
                <Play />
                Play thread
              </Link>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <Popover open={detail.mobileWidthOpen} onOpenChange={detail.setMobileWidthOpen}>
          <PopoverAnchor className="absolute" />
          <PopoverContent align="end" className="w-72 max-w-[calc(100vw-2rem)]">
            <WidthFields id="export-width-mobile" onExport={detail.onExport} />
          </PopoverContent>
        </Popover>
      </div>
      {detail.errorCopy ? (
        <p className="text-destructive px-4 pb-2 text-sm lg:hidden" role="alert">
          {detail.errorCopy}
        </p>
      ) : null}
    </div>
  );
}

export function RollDetailPanel({ share = null }: { share?: ShareListItem | null }) {
  const detail = useRollDetail();
  const { roll } = detail;
  return (
    <div className="flex w-full min-w-0 flex-col gap-6 p-4 md:p-6">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="app-detail-title-panel text-[32px] leading-none font-semibold tracking-tight break-words">
            {roll.recipe}
          </h1>
          <p className="text-muted-foreground mt-2 font-mono text-xs break-all tabular-nums">
            rev {roll.revision} · {roll.seed}
          </p>
        </div>
        <Button
          type="button"
          variant={detail.starred ? 'secondary' : 'outline'}
          className="app-detail-desktop-only min-h-11 shrink-0"
          aria-pressed={detail.starred}
          aria-label={detail.starred ? `Starred ${roll.recipe}` : `Star ${roll.recipe}`}
          disabled={detail.pending}
          onClick={detail.onStar}
        >
          <Star className={detail.starred ? 'fill-current' : undefined} />
          {detail.starred ? 'Starred' : 'Star'}
        </Button>
      </div>
      <p role="status" className="sr-only">
        {detail.status}
      </p>
      <div className="app-detail-desktop-only flex-col gap-3">
        <RerollButton
          engineVersion={roll.engineVersion}
          currentEngine={detail.currentEngine}
          disabled={detail.rerolling}
          onReroll={(engine) => detail.onReroll(roll.id, engine)}
        />
        <DownloadSplit onExport={detail.onExport} inputId="export-width" />
        <Button asChild variant="outline" className="min-h-11">
          <Link to={`/lab?rollId=${encodeURIComponent(roll.id)}`}>Open in Lab</Link>
        </Button>
        <Button asChild variant="outline" className="min-h-11">
          <Link to={`/lab?rollId=${encodeURIComponent(roll.id)}&flipbook=1`}>
            <Play />
            Play thread
          </Link>
        </Button>
        {detail.errorCopy ? (
          <p className="text-destructive text-sm" role="alert">
            {detail.errorCopy}
          </p>
        ) : null}
      </div>
      <RollShareControls rollId={roll.id} initialShare={share} />
      <div className="rounded-lg border bg-card p-4">
        <RollThreadPanel
          thread={detail.thread}
          currentEngine={detail.currentEngine}
          pending={detail.rerolling}
          onReroll={detail.onReroll}
        />
      </div>
      <dl className="grid grid-cols-1 gap-4 text-sm">
        <div>
          <dt className="text-muted-foreground text-xs">Engine</dt>
          <dd className="font-mono text-[13px] break-all tabular-nums">{roll.engineVersion}</dd>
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
            <Button type="button" variant="ghost" className="min-h-11 shrink-0" onClick={detail.copyId}>
              Copy
            </Button>
          </dt>
          <dd>
            <code className="block font-mono text-xs break-all tabular-nums">{roll.id}</code>
          </dd>
        </div>
      </dl>
    </div>
  );
}

/** Story and fallback composition. The route puts the panel in the right AppPanels slot. */
export function RollDetail({
  roll,
  backHref,
  thread,
  artSrc,
  defaultFullscreen = false,
  currentEngine = '2.0.0'
}: {
  roll: RollFeedItem;
  backHref: string;
  thread?: RollThread;
  artSrc?: string;
  defaultFullscreen?: boolean;
  currentEngine?: string;
}) {
  return (
    <RollDetailProvider
      roll={roll}
      thread={thread}
      currentEngine={currentEngine}
      backHref={backHref}
      artSrc={artSrc}
      defaultFullscreen={defaultFullscreen}
    >
      <div className="app-panels flex min-h-svh flex-col lg:flex-row" data-layout="auto">
        <RollDetailStage />
        <div className="w-full min-w-0 lg:w-[360px] lg:shrink-0 lg:border-l">
          <RollDetailPanel />
        </div>
      </div>
    </RollDetailProvider>
  );
}

function DownloadSplit({ onExport, inputId }: { onExport: (kind: 'png' | 'svg') => void; inputId: string }) {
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
                className="min-h-11 min-w-11 rounded-l-none border-l border-primary-foreground/20 px-0"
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
                Size & print…
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </PopoverAnchor>
      <PopoverContent align="end" className="w-72">
        <WidthFields id={inputId} onExport={onExport} />
      </PopoverContent>
    </Popover>
  );
}

function WidthFields({ id, onExport }: { id: string; onExport: (kind: 'png' | 'svg') => void }) {
  const detail = useRollDetail();
  let sizeHint = '';
  if (detail.printSize) {
    try {
      const size = resolvePrintSize(detail.printSize, {
        dpi: 300,
        bleed: detail.printBleed,
        cropMarks: detail.printCropMarks
      });
      sizeHint = `${size.widthPx} × ${size.heightPx} px at ${size.dpi} DPI · ${size.width} × ${size.height}`;
    } catch (error) {
      sizeHint = error instanceof Error ? error.message : 'That print size is not available.';
    }
  }

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        onExport('png');
      }}
    >
      <label htmlFor={`${id}-size`} className="flex flex-col gap-1 text-base">
        Print size
        <Select
          value={detail.printSize || 'none'}
          onValueChange={(value) => detail.setPrintSize(value === 'none' ? '' : value)}
        >
          <SelectTrigger id={`${id}-size`} className="h-11! w-full text-base">
            <SelectValue placeholder="Custom width / original" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="none">Custom width / original</SelectItem>
            {PRINT_PRESETS.map((preset) => (
              <SelectItem key={preset.id} value={preset.id}>
                {preset.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </label>
      {detail.printSize ? (
        <>
          <p className="text-muted-foreground text-sm tabular-nums" role="note">
            {sizeHint}
          </p>
          <div className="flex flex-col gap-2 text-sm">
            <label className="flex min-h-11 items-center gap-2">
              <input
                type="checkbox"
                className="size-4 accent-primary"
                checked={detail.printBleed}
                onChange={(event) => detail.setPrintBleed(event.target.checked)}
              />
              Bleed · 0.125 in past trim
            </label>
            <label className="flex min-h-11 items-center gap-2">
              <input
                type="checkbox"
                className="size-4 accent-primary"
                checked={detail.printCropMarks}
                onChange={(event) => detail.setPrintCropMarks(event.target.checked)}
              />
              Crop marks
            </label>
          </div>
        </>
      ) : (
        <label htmlFor={id} className="flex flex-col gap-1 text-base">
          Width
          <Input
            id={id}
            value={detail.width}
            inputMode="numeric"
            placeholder="Original"
            className="h-11 text-base"
            onChange={(event) => detail.setWidth(event.target.value)}
          />
        </label>
      )}
      <div className="flex gap-2">
        <Button type="submit" className="min-h-11 flex-1">
          Download PNG
        </Button>
        <Button type="button" variant="outline" className="min-h-11" onClick={() => onExport('svg')}>
          Download SVG
        </Button>
      </div>
      {detail.errorCopy ? (
        <p className="text-destructive text-sm" role="alert">
          {detail.errorCopy}
        </p>
      ) : null}
    </form>
  );
}
