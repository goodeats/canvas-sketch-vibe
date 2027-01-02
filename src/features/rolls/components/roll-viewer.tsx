import { ChevronLeft, ChevronRight, Maximize2, X } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { CopyRecipeButton } from '@/components/ui/copy-recipe-button';
import { Dialog, DialogClose, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { ShareArt } from '@/features/export/share-art';
import { redirectIfSignedOut } from '@/lib/sign-in';
import { cn } from '@/lib/utils';
import { useRollAnimation } from './roll-animation';

export type ViewableRoll = {
  id: string;
  seed?: string | null;
  recipe?: string;
  artSrc?: string;
  publicUrl?: string;
  /** Public shares can supply their published recipe, or null for image-only. */
  recipeJson?: unknown;
};

function rollViewerLabel({ recipe, seed }: ViewableRoll) {
  const title = recipe ?? 'Roll';
  return seed ? `${title}, seed ${seed}` : title;
}

export function RollViewerButton({
  roll,
  className,
  onOpen
}: {
  roll: ViewableRoll;
  className?: string;
  onOpen: (id: string) => void;
}) {
  return (
    <Button
      type="button"
      variant="secondary"
      className={cn('size-11 md:hidden', className)}
      aria-label={`View ${rollViewerLabel(roll)} fullscreen`}
      aria-haspopup="dialog"
      onClick={(event) => {
        event.currentTarget.focus({ preventScroll: true });
        onOpen(roll.id);
      }}
    >
      <Maximize2 aria-hidden="true" />
    </Button>
  );
}

function RecipeInspector({ roll, id }: { roll: ViewableRoll; id: string }) {
  const [text, setText] = useState(() => JSON.stringify(roll.recipeJson, null, 2));
  const { id: rollId, recipeJson } = roll;
  const [loadFailed, setLoadFailed] = useState(false);
  const [copyStatus, setCopyStatus] = useState<'copied' | 'failed'>();

  useEffect(() => {
    if (recipeJson !== undefined) return;
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch(`/api/rolls/${encodeURIComponent(rollId)}.json`, {
          signal: controller.signal
        });
        if (redirectIfSignedOut(response)) return;
        if (!response.ok) throw new Error('Recipe unavailable.');
        const { recipe } = (await response.json()) as { recipe?: unknown };
        if (!recipe || typeof recipe !== 'object') throw new Error('Recipe unavailable.');
        if (!controller.signal.aborted) setText(JSON.stringify(recipe, null, 2));
      } catch {
        if (!controller.signal.aborted) setLoadFailed(true);
      }
    }
    void load();
    return () => controller.abort();
  }, [rollId, recipeJson]);

  async function copy() {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopyStatus('copied');
    } catch {
      setCopyStatus('failed');
    }
  }

  return (
    <section
      id={id}
      aria-label="Recipe JSON"
      className="flex h-[min(52dvh,32rem)] min-h-0 flex-col gap-2 border-t border-hairline bg-background p-3 text-foreground"
    >
      <div className="flex shrink-0 items-center justify-between gap-2">
        <h2 className="text-sm font-medium">Recipe JSON</h2>
        <CopyRecipeButton
          copied={copyStatus === 'copied'}
          disabled={!text}
          className="min-h-11"
          onCopy={() => void copy()}
        />
      </div>
      {text ? (
        <textarea
          aria-label="Saved recipe"
          readOnly
          value={text}
          spellCheck={false}
          className="min-h-0 w-full flex-1 resize-none overflow-auto overscroll-contain rounded-md bg-muted p-3 font-mono text-base"
        />
      ) : loadFailed ? (
        <p role="alert">Could not load the recipe. Close and reopen JSON to try again.</p>
      ) : (
        <p role="status">Loading recipe…</p>
      )}
      <p role="status" className={copyStatus === 'failed' ? 'text-destructive' : 'sr-only'}>
        {copyStatus === 'copied'
          ? 'Recipe JSON copied.'
          : copyStatus === 'failed'
            ? 'Could not copy the recipe.'
            : ''}
      </p>
    </section>
  );
}

export function RollViewer({
  rolls,
  openId,
  onOpenChange
}: {
  rolls: readonly ViewableRoll[];
  openId: string | null;
  onOpenChange: (id: string | null) => void;
}) {
  const recipeId = useId();
  const index = rolls.findIndex((roll) => roll.id === openId);
  const roll = rolls[index];
  const animation = useRollAnimation(roll?.id, Boolean(roll?.publicUrl));
  const opener = useRef<HTMLElement | null>(null);
  const [showJson, setShowJson] = useState(false);
  const [failedArt, setFailedArt] = useState<string>();
  const label = roll ? rollViewerLabel(roll) : 'Roll viewer';
  const artSrc = roll && (roll.artSrc ?? `/api/rolls/${encodeURIComponent(roll.id)}.png`);

  useEffect(() => {
    if (openId === null || roll) return;
    // A list can change while open, for example after a batch triage rollback.
    setShowJson(false);
    setFailedArt(undefined);
    onOpenChange(null);
  }, [openId, roll, onOpenChange]);

  return (
    <Dialog
      open={Boolean(roll)}
      onOpenChange={(open) => {
        if (!open) {
          setShowJson(false);
          setFailedArt(undefined);
          onOpenChange(null);
        }
      }}
    >
      <DialogContent
        showCloseButton={false}
        aria-describedby={undefined}
        className="inset-0 flex h-dvh max-w-none translate-x-0 translate-y-0 flex-col gap-0 overflow-hidden rounded-none border-0 bg-mat p-0 pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] text-foreground data-open:zoom-in-100 data-closed:zoom-out-100 sm:max-w-none"
        onOpenAutoFocus={() => {
          opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          opener.current?.focus({ preventScroll: true });
          opener.current = null;
        }}
      >
        <div className="flex shrink-0 items-center gap-2 bg-background px-3 py-2">
          <DialogTitle className="min-w-0 flex-1 truncate">{label}</DialogTitle>
          {animation.control}
          {artSrc && failedArt !== artSrc ? (
            <ShareArt key={roll?.id} src={artSrc} publicUrl={roll?.publicUrl} />
          ) : null}
          {roll && roll.recipeJson !== null ? (
            <Button
              type="button"
              variant={showJson ? 'secondary' : 'ghost'}
              className="min-h-11"
              aria-expanded={showJson}
              aria-controls={showJson ? recipeId : undefined}
              onClick={() => setShowJson(!showJson)}
            >
              JSON
            </Button>
          ) : null}
          <DialogClose asChild>
            <Button type="button" variant="ghost" className="size-11" aria-label="Exit fullscreen">
              <X aria-hidden="true" />
            </Button>
          </DialogClose>
        </div>
        <div className="relative grid min-h-0 flex-1 place-items-center">
          {artSrc && failedArt !== artSrc ? (
            <img
              key={artSrc}
              src={animation.src ?? artSrc}
              alt={`${label}, fullscreen`}
              className="absolute inset-0 size-full object-contain"
              onError={() => setFailedArt(artSrc)}
            />
          ) : (
            <p className="p-4 text-center text-muted-foreground">Preview unavailable for this roll.</p>
          )}
        </div>
        {roll && showJson && roll.recipeJson !== null ? (
          <RecipeInspector key={roll.id} roll={roll} id={recipeId} />
        ) : null}
        {rolls.length > 1 ? (
          <div className="flex shrink-0 items-center justify-center gap-4 bg-background px-3 py-2">
            <Button
              type="button"
              variant="ghost"
              className="size-11 aria-disabled:opacity-40"
              aria-label="Previous roll"
              aria-disabled={index <= 0}
              onClick={() => {
                if (index > 0) onOpenChange(rolls[index - 1].id);
              }}
            >
              <ChevronLeft aria-hidden="true" />
            </Button>
            <p role="status" className="text-sm text-muted-foreground tabular-nums">
              {index + 1} / {rolls.length}
            </p>
            <Button
              type="button"
              variant="ghost"
              className="size-11 aria-disabled:opacity-40"
              aria-label="Next roll"
              aria-disabled={index >= rolls.length - 1}
              onClick={() => {
                if (index < rolls.length - 1) onOpenChange(rolls[index + 1].id);
              }}
            >
              <ChevronRight aria-hidden="true" />
            </Button>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
