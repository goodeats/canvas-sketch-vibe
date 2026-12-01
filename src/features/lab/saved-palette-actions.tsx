import type { PaletteSummary } from '@shared/saved-designs';
import { useEffect, useId, useState } from 'react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog';
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { useIsMobile } from '@/hooks/use-mobile';
import {
  type ApplyPaletteMode,
  applyNamedPalette,
  canOverwritePalette,
  defaultApplyMode,
  type LayerPaletteSource,
  listSavedPalettes,
  namedPaletteExists,
  saveNamedPalette
} from './saved-palettes-client';

function PaletteSwatches({ colors, name }: { colors: string[]; name: string }) {
  return (
    <div
      className="flex h-8 w-full min-w-0 shrink-0 overflow-hidden rounded-md border border-input"
      aria-hidden
      title={name}
    >
      {colors.map((color, index) => (
        <span
          key={`${color}-${index}`}
          className="min-h-8 min-w-0 flex-1 basis-0"
          style={{ backgroundColor: color }}
        />
      ))}
    </div>
  );
}

function ApplyPaletteBody({
  designs,
  loading,
  error,
  mode,
  canLink,
  pendingId,
  onMode,
  onApply
}: {
  designs: PaletteSummary[];
  loading: boolean;
  error: string | null;
  mode: ApplyPaletteMode;
  canLink: boolean;
  pendingId: string | null;
  onMode: (mode: ApplyPaletteMode) => void;
  onApply: (design: PaletteSummary) => void;
}) {
  const copyId = useId();
  const linkId = useId();

  return (
    <div className="flex min-w-0 flex-col gap-4 px-4 pb-4">
      <RadioGroup
        value={mode}
        onValueChange={(value) => onMode(value as ApplyPaletteMode)}
        className="gap-2"
        aria-label="Apply mode"
      >
        <label
          htmlFor={copyId}
          className="flex min-h-11 min-w-0 cursor-pointer items-start gap-3 rounded-lg border border-input px-3 py-2"
        >
          <RadioGroupItem id={copyId} value="copy" className="mt-1 size-5" />
          <span className="min-w-0">
            <span className="block font-medium text-sm">Unlinked copy</span>
            <span className="block text-muted-foreground text-sm">
              Paste colors into this layer. Default — not linked to the named palette.
            </span>
          </span>
        </label>
        <label
          htmlFor={linkId}
          className={`flex min-h-11 min-w-0 items-start gap-3 rounded-lg border border-input px-3 py-2 ${
            canLink ? 'cursor-pointer' : 'opacity-60'
          }`}
        >
          <RadioGroupItem id={linkId} value="link" className="mt-1 size-5" disabled={!canLink} />
          <span className="min-w-0">
            <span className="block font-medium text-sm">Link live</span>
            <span className="block text-muted-foreground text-sm">
              {canLink
                ? 'Keep this layer linked to the named palette in the store.'
                : 'Name this recipe to link a palette live.'}
            </span>
          </span>
        </label>
      </RadioGroup>

      {error ? (
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
      ) : null}

      {loading ? <p className="text-muted-foreground text-sm">Loading saved palettes…</p> : null}

      {!loading && designs.length === 0 ? (
        <p className="text-muted-foreground text-sm">No saved palettes yet. Save one from this layer.</p>
      ) : null}

      <ul className="flex min-w-0 flex-col gap-2">
        {designs.map((design) => (
          <li key={design.id} className="min-w-0">
            <Button
              type="button"
              variant="outline"
              className="flex h-auto min-h-11 w-full min-w-0 flex-col items-stretch gap-2 px-3 py-2"
              disabled={pendingId !== null}
              onClick={() => onApply(design)}
            >
              <span className="flex min-w-0 items-center justify-between gap-2">
                <span className="truncate font-medium text-sm">{design.name}</span>
                <span className="shrink-0 text-muted-foreground text-xs">
                  {pendingId === design.id ? 'Applying…' : `${design.colors.length} colors`}
                </span>
              </span>
              <PaletteSwatches colors={design.colors} name={design.name} />
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function SavePaletteDialog({
  open,
  title,
  description,
  initialName,
  pending,
  error,
  onOpenChange,
  onSubmit
}: {
  open: boolean;
  title: string;
  description: string;
  initialName: string;
  pending: boolean;
  error: string | null;
  onOpenChange: (open: boolean) => void;
  onSubmit: (name: string) => void;
}) {
  const nameId = useId();
  const [name, setName] = useState(initialName);

  useEffect(() => {
    if (open) setName(initialName);
  }, [open, initialName]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md" showCloseButton>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <form
          className="flex min-w-0 flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            onSubmit(name.trim());
          }}
        >
          <div className="flex min-w-0 flex-col gap-1.5">
            <Label htmlFor={nameId}>Name</Label>
            <Input
              id={nameId}
              autoComplete="off"
              autoFocus
              className="min-h-11 text-base"
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={80}
            />
          </div>
          {error ? (
            <p role="alert" className="text-destructive text-sm">
              {error}
            </p>
          ) : null}
          <DialogFooter>
            <Button type="button" variant="outline" className="min-h-11" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" className="min-h-11" disabled={pending || name.trim() === ''}>
              {pending ? 'Saving…' : 'Save palette'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Save / Apply / Overwrite controls for one Lab layer's palette. */
export function SavedPaletteActions({
  colors,
  layerIndex,
  recipeName,
  source,
  onColors,
  onSource
}: {
  colors: string[];
  layerIndex: number;
  recipeName: string | null;
  source: LayerPaletteSource | null;
  onColors: (colors: string[]) => void;
  onSource: (source: LayerPaletteSource | null) => void;
}) {
  const isMobile = useIsMobile();
  const canLink = Boolean(recipeName?.trim());
  const [applyOpen, setApplyOpen] = useState(false);
  const [saveOpen, setSaveOpen] = useState(false);
  const [saveAsOpen, setSaveAsOpen] = useState(false);
  const [overwriteOpen, setOverwriteOpen] = useState(false);
  const [mode, setMode] = useState<ApplyPaletteMode>(defaultApplyMode());
  const [designs, setDesigns] = useState<PaletteSummary[]>([]);
  const [listLoading, setListLoading] = useState(false);
  const [listError, setListError] = useState<string | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [savePending, setSavePending] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    if (!applyOpen) return;
    let cancelled = false;
    setListLoading(true);
    setListError(null);
    void listSavedPalettes()
      .then((next) => {
        if (!cancelled) setDesigns(next);
      })
      .catch((caught: unknown) => {
        if (!cancelled) {
          setListError(caught instanceof Error ? caught.message : 'Could not load saved palettes.');
        }
      })
      .finally(() => {
        if (!cancelled) setListLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [applyOpen]);

  useEffect(() => {
    if (!canLink && mode === 'link') setMode('copy');
  }, [canLink, mode]);

  async function applyDesign(design: PaletteSummary) {
    setPendingId(design.id);
    setListError(null);
    try {
      if (mode === 'link') {
        if (!recipeName?.trim()) {
          throw new Error('Name this recipe to link a palette live.');
        }
        const applied = await applyNamedPalette({
          palette: design.id,
          recipe: recipeName.trim(),
          layerIndex,
          mode: 'link'
        });
        onColors([...applied.colors]);
        onSource({ id: applied.palette.id, name: applied.palette.name, linked: true });
      } else if (recipeName?.trim()) {
        const applied = await applyNamedPalette({
          palette: design.id,
          recipe: recipeName.trim(),
          layerIndex,
          mode: 'copy'
        });
        onColors([...applied.colors]);
        onSource({ id: applied.palette.id, name: applied.palette.name, linked: false });
      } else {
        onColors([...design.colors]);
        onSource({ id: design.id, name: design.name, linked: false });
      }
      setApplyOpen(false);
    } catch (caught) {
      setListError(caught instanceof Error ? caught.message : 'Could not apply palette.');
    } finally {
      setPendingId(null);
    }
  }

  async function persistPalette(name: string, asNew: boolean) {
    setSavePending(true);
    setSaveError(null);
    try {
      if (await namedPaletteExists(name)) {
        setSaveError(`A palette named “${name}” already exists. Use Overwrite to replace it.`);
        return;
      }
      const saved = await saveNamedPalette({ name, colors });
      onSource({ id: saved.design.id, name: saved.design.name, linked: source?.linked ?? false });
      if (asNew) setSaveAsOpen(false);
      else setSaveOpen(false);
    } catch (caught) {
      setSaveError(caught instanceof Error ? caught.message : 'Could not save palette.');
    } finally {
      setSavePending(false);
    }
  }

  async function overwritePalette() {
    if (!source) return;
    setSavePending(true);
    setActionError(null);
    try {
      const saved = await saveNamedPalette({ name: source.name, colors });
      onSource({ id: saved.design.id, name: saved.design.name, linked: source.linked });
      setOverwriteOpen(false);
    } catch (caught) {
      setActionError(caught instanceof Error ? caught.message : 'Could not overwrite palette.');
    } finally {
      setSavePending(false);
    }
  }

  const applyBody = (
    <ApplyPaletteBody
      designs={designs}
      loading={listLoading}
      error={listError}
      mode={mode}
      canLink={canLink}
      pendingId={pendingId}
      onMode={setMode}
      onApply={(design) => {
        void applyDesign(design);
      }}
    />
  );

  return (
    <section className="flex min-w-0 flex-col gap-2" aria-label="Saved palettes">
      <div className="flex min-w-0 flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          className="min-h-11 flex-1"
          onClick={() => {
            setMode(defaultApplyMode());
            setApplyOpen(true);
          }}
        >
          Apply palette
        </Button>
        <Button
          type="button"
          variant="outline"
          className="min-h-11 flex-1"
          onClick={() => {
            setSaveError(null);
            setSaveOpen(true);
          }}
        >
          Save palette
        </Button>
      </div>
      <div className="flex min-w-0 flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          className="min-h-11 flex-1"
          onClick={() => {
            setSaveError(null);
            setSaveAsOpen(true);
          }}
        >
          Save as
        </Button>
        {canOverwritePalette(source) ? (
          <Button
            type="button"
            variant="outline"
            className="min-h-11 flex-1"
            onClick={() => {
              setActionError(null);
              setOverwriteOpen(true);
            }}
          >
            Overwrite
          </Button>
        ) : null}
      </div>
      {source ? (
        <p className="text-muted-foreground text-sm">
          {source.linked ? `Linked to “${source.name}”.` : `From “${source.name}” (unlinked).`}
        </p>
      ) : null}
      {actionError ? (
        <p role="alert" className="text-destructive text-sm">
          {actionError}
        </p>
      ) : null}

      {isMobile ? (
        <Drawer open={applyOpen} onOpenChange={setApplyOpen}>
          <DrawerContent className="max-h-[85dvh]">
            <DrawerHeader>
              <DrawerTitle>Apply palette</DrawerTitle>
              <DrawerDescription>
                Choose a saved palette. Unlinked copy pastes colors; Link live keeps a store binding.
              </DrawerDescription>
            </DrawerHeader>
            <div className="min-h-0 overflow-y-auto">{applyBody}</div>
          </DrawerContent>
        </Drawer>
      ) : (
        <Sheet open={applyOpen} onOpenChange={setApplyOpen}>
          <SheetContent side="right" className="w-full max-w-md gap-0 p-0 sm:max-w-md">
            <SheetHeader className="border-b">
              <SheetTitle>Apply palette</SheetTitle>
              <SheetDescription>
                Choose a saved palette. Unlinked copy pastes colors; Link live keeps a store binding.
              </SheetDescription>
            </SheetHeader>
            <div className="min-h-0 flex-1 overflow-y-auto pt-2">{applyBody}</div>
          </SheetContent>
        </Sheet>
      )}

      <SavePaletteDialog
        open={saveOpen}
        title="Save palette"
        description="Store this layer’s colors as a named palette."
        initialName=""
        pending={savePending}
        error={saveError}
        onOpenChange={setSaveOpen}
        onSubmit={(name) => {
          void persistPalette(name, false);
        }}
      />

      <SavePaletteDialog
        open={saveAsOpen}
        title="Save as"
        description="Store a copy of this layer’s colors under a new name."
        initialName=""
        pending={savePending}
        error={saveError}
        onOpenChange={setSaveAsOpen}
        onSubmit={(name) => {
          void persistPalette(name, true);
        }}
      />

      <AlertDialog open={overwriteOpen} onOpenChange={setOverwriteOpen}>
        <AlertDialogContent size="sm">
          <AlertDialogHeader>
            <AlertDialogTitle>Overwrite “{source?.name}”?</AlertDialogTitle>
            <AlertDialogDescription>
              Replace the named palette’s colors with this layer’s current swatches
              {source?.linked ? '. Live-linked recipes will get a new revision.' : '.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {actionError ? (
            <p role="alert" className="text-destructive text-sm">
              {actionError}
            </p>
          ) : null}
          <AlertDialogFooter>
            <AlertDialogCancel className="min-h-11">Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="min-h-11"
              disabled={savePending}
              onClick={(event) => {
                event.preventDefault();
                void overwritePalette();
              }}
            >
              {savePending ? 'Overwriting…' : 'Overwrite'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
