import { usePostHog } from '@posthog/react';
import type { RollFeedItem } from '@shared/rolls/feed';
import type { ShareListItem } from '@shared/rolls/shares';
import type { RollThread } from '@shared/rolls/thread';
import { Ellipsis, Play, Star } from 'lucide-react';
import { type CSSProperties, createContext, type ReactNode, useContext, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu';
import type { ExportTarget } from '@/features/export/build-export-request';
import { ExportSheetTrigger } from '@/features/export/export-sheet';
import { cn } from '@/lib/utils';
import { RejectItem } from './reject-item';
import { useRollAnimation } from './roll-animation';
import { RollCreated } from './roll-art';
import { RollShareControls } from './roll-share-controls';
import { emptyThread, RerollButton, RollThread as RollThreadPanel } from './roll-thread';
import { rollTransitionName } from './roll-time';
import { RollViewer } from './roll-viewer';

async function readError(response: Response): Promise<string> {
  const payload = (await response.json().catch(() => null)) as { message?: unknown } | null;
  return typeof payload?.message === 'string' ? payload.message : 'Request failed.';
}

function rollExportTarget(roll: RollFeedItem) {
  return {
    kind: 'roll' as const,
    rollId: roll.id,
    title: roll.recipe,
    seed: roll.seed,
    canvasWidth: roll.canvasWidth,
    canvasHeight: roll.canvasHeight
  };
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
  failed: boolean;
  loaded: boolean;
  setLoaded: (loaded: boolean) => void;
  setFailed: (failed: boolean) => void;
  artSrc: string;
  fullscreen: boolean;
  setFullscreen: (open: boolean) => void;
  onStar: () => void;
  onReroll: (rollId: string, engine: 'same' | 'current') => void;
  copyId: () => void;
  exportTarget: ExportTarget;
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
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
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
        failed,
        loaded,
        setLoaded,
        setFailed,
        artSrc: imageSrc,
        fullscreen,
        setFullscreen,
        onStar: () => void onStar(),
        onReroll: (rollId, engine) => void onReroll(rollId, engine),
        copyId: () => void copyId(),
        exportTarget: rollExportTarget(roll)
      }}
    >
      {children}
      <RollViewer
        rolls={[{ ...roll, artSrc: imageSrc }]}
        openId={fullscreen ? roll.id : null}
        onOpenChange={(id) => setFullscreen(id !== null)}
      />
    </RollDetailContext.Provider>
  );
}

export function RollDetailStage() {
  const detail = useRollDetail();
  const { roll } = detail;
  const animation = useRollAnimation(roll.id);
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
            aria-haspopup="dialog"
            onClick={(event) => {
              event.currentTarget.focus({ preventScroll: true });
              detail.setFullscreen(true);
            }}
          >
            <img
              src={animation.src ?? detail.artSrc}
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
      {animation.control}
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
        <ExportSheetTrigger
          className="min-h-11 min-w-11 flex-1"
          label="Export"
          target={detail.exportTarget}
        />
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button type="button" variant="outline" className="size-11" aria-label="More actions">
              <Ellipsis />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <RejectItem roll={roll} />
            <DropdownMenuItem asChild className="min-h-11">
              <Link to={`/lab?rollId=${encodeURIComponent(roll.id)}`}>Open in Lab</Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild className="min-h-11">
              <Link to={`/lab?rollId=${encodeURIComponent(roll.id)}&flipbook=1`}>
                <Play />
                Flipbook
              </Link>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );
}

export function RollDetailPanel({ share = null, origin }: { share?: ShareListItem | null; origin: string }) {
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
        <ExportSheetTrigger className="min-h-11 w-full" label="Export" target={detail.exportTarget} />
        <Button asChild variant="outline" className="min-h-11">
          <Link to={`/lab?rollId=${encodeURIComponent(roll.id)}`}>Open in Lab</Link>
        </Button>
        <Button asChild variant="outline" className="min-h-11">
          <Link to={`/lab?rollId=${encodeURIComponent(roll.id)}&flipbook=1`}>
            <Play />
            Flipbook
          </Link>
        </Button>
      </div>
      <section
        className="flex flex-col gap-2 rounded-lg border bg-card p-4"
        aria-labelledby="roll-share-heading"
      >
        <h2 id="roll-share-heading" className="text-sm font-medium">
          Share
        </h2>
        <RollShareControls key={roll.id} rollId={roll.id} origin={origin} initialShare={share} />
      </section>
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
            <RollCreated iso={roll.createdAt} />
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
  currentEngine = '2.0.0',
  share
}: {
  roll: RollFeedItem;
  backHref: string;
  thread?: RollThread;
  artSrc?: string;
  defaultFullscreen?: boolean;
  currentEngine?: string;
  share?: ShareListItem;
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
          <RollDetailPanel share={share} origin="https://traingles.com" />
        </div>
      </div>
    </RollDetailProvider>
  );
}
