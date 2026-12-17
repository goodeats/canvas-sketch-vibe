import { ENGINE_VERSION, generate, newSeed, RecipeError } from '@canvas-sketch-vibe/triangle-core';
import type { LabIssue, LabOpen } from '@shared/rolls/lab';
import { Play } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import type { AppPanelsLayout } from '@/components/layout/app-panels';
import { EditorLayout } from '@/components/layout/editor-layout';
import { Button } from '@/components/ui/button';
import { IconButton } from '@/components/ui/icon-button';
import { downloadExport, toastExportSuccess } from '@/features/export/download-export';
import { loadExportPreset } from '@/features/export/use-export-preset';
import type { LabInspectorState } from './controls/layer-fields';
import { LabComposer, LabComposerTrigger, useLabComposerShortcut } from './lab-composer';
import { LabControls } from './lab-controls';
import {
  asDraft,
  blankRecipe,
  editRecipe,
  hasLabImage,
  type LayerDraft,
  parseLabDraft,
  type RecipeDraft,
  setImage
} from './lab-draft';
import { focusLabTarget } from './lab-focus';
import { LAB_LIVE_PREVIEW_ITEM_CEILING, recipeItemCount } from './lab-item-estimate';
import {
  addLayer,
  deleteLayer,
  duplicateLayer,
  insertAt,
  mapLayerIssues,
  moveAt,
  moveLayer,
  removeAt,
  resizeHidden,
  toggleHidden,
  visibleRecipe
} from './lab-layers';
import { LabPresetDialog } from './lab-preset-gallery';
import { describeSaveFailure, missingNameFailure } from './lab-save-error';
import { LabStage } from './lab-stage';
import { LabStart } from './lab-start';
import { OnionSkinToggle } from './onion-skin';
import { ThreadFlipbook } from './thread-flipbook';
import { frameNeighbours } from './thread-frames';
import { useLabPreview } from './use-lab-preview';

function issuesOf(error: unknown): { issues: LabIssue[]; message: string } {
  if (error instanceof RecipeError) {
    return {
      message: error.message,
      issues: error.issues.map((issue) => ({
        path: issue.path.map((part) => String(part)).join('.'),
        message: issue.message
      }))
    };
  }
  return { issues: [], message: error instanceof Error ? error.message : 'Could not preview.' };
}

function createLayerKeys(count: number): string[] {
  return Array.from({ length: count }, () => crypto.randomUUID());
}

function resizeKeys(keys: string[], count: number): string[] {
  if (keys.length === count) return keys;
  if (keys.length > count) return keys.slice(0, count);
  return [...keys, ...createLayerKeys(count - keys.length)];
}

function LabSession({
  open,
  staging,
  layout,
  className,
  panel = 'dock'
}: {
  open: LabOpen;
  staging: boolean;
  layout?: AppPanelsLayout;
  className?: string;
  /** Phone stories keep the controls in the page so they are visible without the panel portal. */
  panel?: 'dock' | 'flow';
}) {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const source = open.source;
  const threadFrames = open.threadFrames ?? [];
  const [startOpen, setStartOpen] = useState(!source && !open.error);
  const [recipe, setRecipe] = useState<RecipeDraft | null>(() =>
    source ? asDraft(source.recipe) : open.error ? blankRecipe() : null
  );
  const [layerKeys, setLayerKeys] = useState<string[]>(() => createLayerKeys(recipe?.layers.length ?? 0));
  const [selectedLayerKey, setSelectedLayerKey] = useState<string | null>(() => layerKeys[0] ?? null);
  const [openSections, setOpenSections] = useState<LabInspectorState['openSections']>({});
  const [composerOpen, setComposerOpen] = useState(false);
  const [hidden, setHidden] = useState<boolean[]>(() =>
    Array.from({ length: recipe?.layers.length ?? 0 }, () => false)
  );
  const [seed, setSeed] = useState(source?.seed ?? '');
  const [engineVersion, setEngineVersion] = useState(source?.engineVersion ?? ENGINE_VERSION);
  const [parentRollId, setParentRollId] = useState<string | null>(source?.parentRollId ?? null);
  const flipbook = searchParams.get('flipbook') === '1' && threadFrames.length > 0;
  const [onionSkin, setOnionSkin] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [forcedIssues, setForcedIssues] = useState<LabIssue[] | null>(null);
  const [forcedError, setForcedError] = useState<string | null>(null);
  const visible = useMemo(() => (recipe ? visibleRecipe(recipe, hidden) : null), [recipe, hidden]);
  const allHidden = Boolean(recipe) && (visible?.recipe.layers.length ?? 0) === 0;
  const preview = useLabPreview(
    startOpen || allHidden ? null : (visible?.recipe ?? null),
    seed,
    engineVersion
  );
  const fullIssues = useMemo(() => {
    if (!recipe) return null;
    try {
      parseLabDraft(recipe);
      return null;
    } catch (caught) {
      return issuesOf(caught);
    }
  }, [recipe]);
  const fullValid = Boolean(recipe) && fullIssues === null;
  const issues =
    forcedIssues ??
    (fullIssues ? fullIssues.issues : mapLayerIssues(preview.issues, visible?.indexMap ?? []));
  const error = forcedError ?? (fullIssues ? fullIssues.message : preview.error) ?? open.error;
  const width = typeof recipe?.canvas.width === 'number' ? recipe.canvas.width : 1;
  const height = typeof recipe?.canvas.height === 'number' ? recipe.canvas.height : 1;
  const selectedLayerIndex = useMemo(() => {
    if (!selectedLayerKey) return 0;
    const index = layerKeys.indexOf(selectedLayerKey);
    return Math.max(index, 0);
  }, [layerKeys, selectedLayerKey]);

  useLabComposerShortcut({
    enabled: !startOpen && !flipbook,
    open: composerOpen,
    onOpen: () => setComposerOpen(true)
  });

  // A fresh Lab has no server seed. Draw one after mount so SSR and hydration
  // agree (the CSPRNG differs between the server and the browser).
  useEffect(() => {
    if (startOpen || seed !== '') return;
    setSeed(newSeed());
  }, [startOpen, seed]);

  function noteFailure(caught: unknown) {
    const failed = issuesOf(caught);
    setForcedIssues(failed.issues);
    setForcedError(failed.message);
  }

  function clearForced() {
    setForcedIssues(null);
    setForcedError(null);
  }

  function startCanvas(imageUri?: string) {
    const next = blankRecipe();
    const nextSeed = newSeed();
    const nextKeys = createLayerKeys(next.layers.length);
    const layer = next.layers[0];
    if (imageUri && layer) {
      setImage(layer, imageUri);
      layer.designs.fill = { basis: 'pixel' };
    }
    clearForced();
    setSaveError(null);
    setRecipe(next);
    setLayerKeys(nextKeys);
    setSelectedLayerKey(nextKeys[0] ?? null);
    setHidden(next.layers.map(() => false));
    setEngineVersion(ENGINE_VERSION);
    setSeed(nextSeed);
    setStartOpen(false);
  }

  /** Keep the perpendicular key/hidden arrays the same length as the edited recipe. */
  function applyRecipe(next: RecipeDraft) {
    const nextKeys = resizeKeys(layerKeys, next.layers.length);
    clearForced();
    setRecipe(next);
    setLayerKeys(nextKeys);
    setSelectedLayerKey((key) => (key && !nextKeys.includes(key) ? (nextKeys[0] ?? null) : key));
    setHidden((values) => resizeHidden(values, next.layers.length));
  }

  function setLayerAt(index: number, layer: LayerDraft) {
    if (!recipe) return;
    clearForced();
    setRecipe(
      editRecipe(recipe, (draft) => {
        draft.layers[index] = layer;
      })
    );
  }

  function moveLayerTo(from: number, to: number) {
    if (!recipe) return;
    const next = moveLayer(recipe, from, to);
    if (next === recipe) return;
    clearForced();
    setRecipe(next);
    setLayerKeys((keys) => moveAt(keys, from, to));
    setHidden((values) => moveAt(values, from, to));
  }

  function duplicateLayerAt(index: number) {
    if (!recipe) return;
    const next = duplicateLayer(recipe, index);
    if (next === recipe) return;
    clearForced();
    setRecipe(next);
    setLayerKeys((keys) => insertAt(keys, index + 1, crypto.randomUUID()));
    // A duplicate starts visible even when the original is hidden.
    setHidden((values) => insertAt(values, index + 1, false));
  }

  function deleteLayerAt(index: number) {
    if (!recipe) return;
    const next = deleteLayer(recipe, index);
    if (next === recipe) return;
    const nextKeys = removeAt(layerKeys, index);
    clearForced();
    setRecipe(next);
    setLayerKeys(nextKeys);
    setSelectedLayerKey((key) => (key === layerKeys[index] ? (nextKeys[0] ?? null) : key));
    setHidden((values) => removeAt(values, index));
  }

  function addNewLayer() {
    if (!recipe) return;
    const next = addLayer(recipe);
    if (next === recipe) return;
    clearForced();
    setRecipe(next);
    setLayerKeys((keys) => [...keys, crypto.randomUUID()]);
    setHidden((values) => [...values, false]);
  }

  function toggleLayerHidden(index: number) {
    clearForced();
    setHidden((values) => toggleHidden(values, index));
  }

  async function persist(nextSeed: string) {
    if (!recipe) return;
    if (!recipe.name?.trim()) {
      const failure = missingNameFailure();
      setSaveError(failure.message);
      setForcedIssues(failure.issues);
      setForcedError(null);
      focusLabTarget({ key: 'name', label: 'Name', path: 'name' });
      return;
    }
    setPending(true);
    setSaveError(null);
    try {
      const parsed = parseLabDraft(recipe);
      // PNG decoding and above-ceiling rendering happen on the server.
      if (!hasLabImage(recipe) && recipeItemCount(parsed) <= LAB_LIVE_PREVIEW_ITEM_CEILING) {
        generate(parsed, nextSeed, engineVersion);
      }
      clearForced();
      const response = await fetch('/api/rolls', {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({
          recipe,
          seed: nextSeed,
          engineVersion,
          ...(parentRollId ? { parentRollId } : {}),
          ...(recipe.name ? { name: recipe.name } : {})
        })
      });
      const body = (await response.json()) as {
        message?: string;
        issues?: LabIssue[];
        roll?: { id: string };
      };
      if (!response.ok || !body.roll) {
        const failure = describeSaveFailure(body);
        setSaveError(failure.message);
        setForcedIssues(failure.issues.length > 0 ? failure.issues : null);
        if (failure.focus) {
          focusLabTarget({ key: 'name', label: 'Name', path: 'name' });
        }
        return;
      }
      setParentRollId(body.roll.id);
      navigate(`/lab?rollId=${body.roll.id}`);
    } catch (caught) {
      noteFailure(caught);
    } finally {
      setPending(false);
    }
  }

  const labExportTarget =
    recipe && fullValid && seed !== ''
      ? {
          kind: 'lab' as const,
          recipe,
          seed,
          engineVersion,
          title: recipe.name || source?.name || 'Lab',
          canvasWidth: width,
          canvasHeight: height
        }
      : null;

  useEffect(() => {
    if (startOpen) return;
    function onKeyDown(event: KeyboardEvent) {
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== 's') return;
      event.preventDefault();
      if (!labExportTarget || pending) return;
      const preset = loadExportPreset();
      void downloadExport(labExportTarget, preset)
        .then((filename) => toastExportSuccess(filename, preset))
        .catch((error) => {
          toast.error(error instanceof Error ? error.message : 'Could not export.');
        });
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [labExportTarget, pending, startOpen]);

  const controls = (
    <LabControls
      recipe={recipe}
      seed={seed}
      engineVersion={engineVersion}
      issues={issues}
      error={error}
      saveError={saveError}
      pending={pending}
      canSave={fullValid && seed !== '' && !pending}
      canExport={Boolean(labExportTarget) && !pending}
      overCeiling={preview.overCeiling}
      exportTarget={labExportTarget}
      layerKeys={layerKeys}
      hidden={hidden}
      inspector={{ selectedKey: selectedLayerKey, openSections }}
      onSelectLayer={setSelectedLayerKey}
      onSectionToggle={(section, open) =>
        setOpenSections((current) => (current[section] === open ? current : { ...current, [section]: open }))
      }
      onRecipe={applyRecipe}
      onLayerChange={setLayerAt}
      onToggleLayerHidden={toggleLayerHidden}
      onDuplicateLayer={duplicateLayerAt}
      onMoveLayer={moveLayerTo}
      onDeleteLayer={deleteLayerAt}
      onAddLayer={addNewLayer}
      onSeed={(next) => {
        clearForced();
        setSeed(next);
      }}
      onEngine={(next) => {
        clearForced();
        setEngineVersion(next);
      }}
      onDice={() => {
        clearForced();
        setSeed(newSeed());
      }}
      onSave={() => {
        void persist(seed);
      }}
      onReroll={() => {
        const nextSeed = newSeed();
        setSeed(nextSeed);
        void persist(nextSeed);
      }}
    />
  );

  const title = recipe?.name || source?.name || 'Lab';
  const focusedIndex = threadFrames.findIndex((frame) => frame.id === source?.parentRollId);
  const neighbours = frameNeighbours(threadFrames, focusedIndex);
  const onionSkinToggle = (
    <OnionSkinToggle pressed={onionSkin} onToggle={() => setOnionSkin((value) => !value)} />
  );

  function openFlipbook() {
    const next = new URLSearchParams(searchParams);
    next.set('flipbook', '1');
    setSearchParams(next);
  }

  function closeFlipbook() {
    if (!searchParams.has('flipbook')) return;
    const next = new URLSearchParams(searchParams);
    next.delete('flipbook');
    setSearchParams(next, { replace: true });
  }

  return (
    <EditorLayout
      staging={staging}
      layout={layout}
      className={className}
      title={startOpen ? <span className="page-title">Lab</span> : undefined}
      right={!startOpen && panel === 'dock' ? controls : undefined}
    >
      {startOpen ? (
        <LabStart
          presets={open.presets}
          recipes={open.recipes}
          canResume={recipe !== null}
          onBlank={() => startCanvas()}
          onImage={startCanvas}
          onResume={() => setStartOpen(false)}
        />
      ) : (
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          {flipbook && threadFrames.length > 0 ? (
            <ThreadFlipbook
              frames={threadFrames}
              title={title}
              onClose={closeFlipbook}
              onionSkin={onionSkin}
              onionSkinToggle={onionSkinToggle}
            />
          ) : (
            <>
              <LabStage
                title={title}
                svg={recipe ? preview.svg : null}
                error={error}
                width={width}
                height={height}
                allHidden={allHidden}
                onionSkin={onionSkin ? neighbours : undefined}
                onionSkinToggle={neighbours.previous || neighbours.next ? onionSkinToggle : undefined}
                action={
                  <>
                    <LabComposerTrigger onOpen={() => setComposerOpen(true)} />
                    {source || open.error ? (
                      <Button asChild variant="outline" size="comfortable">
                        <Link to="/lab">New</Link>
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        variant="outline"
                        size="comfortable"
                        disabled={pending}
                        onClick={() => setStartOpen(true)}
                      >
                        New
                      </Button>
                    )}
                    <LabPresetDialog presets={open.presets} />
                    <Button asChild variant="ghost" size="comfortable">
                      <Link to="/guides">Help</Link>
                    </Button>
                    {threadFrames.length > 0 ? (
                      <IconButton
                        type="button"
                        variant="outline"
                        className="min-h-11 min-w-11 shrink-0"
                        label="Play thread"
                        onClick={openFlipbook}
                      >
                        <Play />
                        <span className="sr-only sm:not-sr-only">Play thread</span>
                      </IconButton>
                    ) : null}
                  </>
                }
              />
              <LabComposer
                open={composerOpen}
                onOpenChange={setComposerOpen}
                layerCount={recipe?.layers.length ?? 0}
                selectedLayerIndex={selectedLayerIndex}
                recipe={recipe}
                seed={seed}
                engineVersion={engineVersion}
                onFocusTarget={focusLabTarget}
              />
            </>
          )}
          {panel === 'flow' ? <div className="min-w-0 border-t">{controls}</div> : null}
        </div>
      )}
    </EditorLayout>
  );
}

export function LabEditor({
  open,
  staging,
  layout,
  className,
  panel
}: {
  open: LabOpen;
  staging: boolean;
  layout?: AppPanelsLayout;
  className?: string;
  panel?: 'dock' | 'flow';
}) {
  const source = open.source;
  const sourceKey = source
    ? `${source.kind}:${source.parentRollId ?? ''}:${source.name}:${source.seed}:${source.engineVersion}`
    : `picker:${open.error ?? ''}`;
  return (
    <LabSession
      key={sourceKey}
      open={open}
      staging={staging}
      layout={layout}
      className={className}
      panel={panel}
    />
  );
}
