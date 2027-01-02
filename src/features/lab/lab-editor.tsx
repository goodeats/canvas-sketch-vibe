import { ENGINE_VERSION, generate, newSeed, RecipeError } from '@canvas-sketch-vibe/triangle-core';
import type { LabIssue, LabOpen } from '@shared/rolls/lab';
import { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { useNavigate, useNavigation, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import type { AppPanelsLayout } from '@/components/layout/app-panels';
import { APP_PANELS_OPEN_DETAILS_EVENT } from '@/components/layout/app-panels';
import { EditorLayout } from '@/components/layout/editor-layout';
import { ExportReadySheet } from '@/features/export/export-ready-sheet';
import type { ReadyExport } from '@/features/export/share-export';
import { RollViewer, RollViewerButton } from '@/features/rolls/components/roll-viewer';
import { useUnsavedChangesGuard } from '@/hooks/use-unsaved-changes-guard';
import { toastSavedArtwork } from '@/lib/saved-artwork';
import type { LabInspectorState } from './controls/layer-fields';
import { serializeLabClipboard } from './lab-clipboard';
import { LabComposer } from './lab-composer';
import { LabControls } from './lab-controls';
import {
  asDraft,
  blankRecipe,
  editRecipe,
  hasLabImage,
  type LayerDraft,
  parentRollIdForLabSave,
  parseLabDraft,
  type RecipeDraft,
  setImage
} from './lab-draft';
import { focusLabTarget } from './lab-focus';
import { type FocusTarget, focusScope, type InspectorScope } from './lab-focus-targets';
import { LabHeaderActions } from './lab-header-actions';
import { createLabHistory, type LabHistory, type LabHistorySnapshot } from './lab-history';
import { consumePreserveLabHistory, preserveLabHistoryAcrossNavigation } from './lab-history-session';
import { LAB_INLINE_SVG_ITEM_CEILING, recipeItemCount } from './lab-item-estimate';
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
import { describeSaveFailure } from './lab-save-error';
import { OVERALL, remapLayers } from './lab-shared';
import { LabStage } from './lab-stage';
import { LabStart } from './lab-start';
import {
  blankLayerSwatchHidden,
  cloneLayerSwatchHidden,
  type LayerSwatchHidden,
  resizeSwatchHidden,
  type SwatchField,
  setSwatchHiddenField
} from './lab-swatches';
import { OnionSkinToggle } from './onion-skin';
import { ThreadFlipbook } from './thread-flipbook';
import { flipbookStillExportTarget, frameNeighbours } from './thread-frames';
import {
  insertPastedLayer,
  pasteLabClipboard,
  rememberLabClipboard,
  useLabDocumentHotkeys
} from './use-lab-document-hotkeys';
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
  previousSvg,
  rememberSvg,
  open,
  staging,
  layout,
  className,
  panel = 'dock',
  history
}: {
  open: LabOpen;
  staging: boolean;
  layout?: AppPanelsLayout;
  className?: string;
  /** Phone stories keep the controls in the page so they are visible without the panel portal. */
  panel?: 'dock' | 'flow';
  history: LabHistory;
  previousSvg: string | null;
  rememberSvg: (svg: string | null) => void;
}) {
  const navigate = useNavigate();
  const navigation = useNavigation();
  const switchingPreset = new URLSearchParams(navigation.location?.search).has('preset');
  const [searchParams, setSearchParams] = useSearchParams();
  const source = open.source;
  const [viewingRoll, setViewingRoll] = useState<string | null>(null);
  const threadFrames = open.threadFrames ?? [];
  const [startOpen, setStartOpen] = useState(!source && !open.error);
  const fallbackName =
    source?.kind === 'preset'
      ? source.name.replace(/[-_]+/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase())
      : 'Untitled Roll';
  const [recipe, setRecipe] = useState<RecipeDraft | null>(() => {
    if (!source) return open.error ? { ...blankRecipe(), name: fallbackName } : null;
    const draft = asDraft(source.recipe);
    if (source.kind === 'preset' && draft.name === source.name) draft.name = fallbackName;
    else if (!draft.name?.trim()) draft.name = source.name || fallbackName;
    return draft;
  });
  const [layerKeys, setLayerKeys] = useState<string[]>(() => createLayerKeys(recipe?.layers.length ?? 0));
  const [selectedLayerKey, setSelectedLayerKey] = useState<string | null>(() => layerKeys[0] ?? null);
  const [openSections, setOpenSections] = useState<LabInspectorState['openSections']>({});
  const [scope, setScope] = useState<InspectorScope>('layers');
  function focusControl(target: FocusTarget) {
    const next = focusScope(target);
    if (next) setScope(next);
    focusLabTarget(target);
  }
  const [composerOpen, setComposerOpen] = useState(false);
  const [hidden, setHidden] = useState<boolean[]>(() =>
    Array.from({ length: recipe?.layers.length ?? 0 }, () => false)
  );
  const [swatchHidden, setSwatchHidden] = useState<LayerSwatchHidden[]>(() =>
    Array.from({ length: recipe?.layers.length ?? 0 }, blankLayerSwatchHidden)
  );
  const [seed, setSeed] = useState(source?.seed ?? '');
  const [engineVersion, setEngineVersion] = useState(source?.engineVersion ?? ENGINE_VERSION);
  const [parentRollId, setParentRollId] = useState<string | null>(source?.parentRollId ?? null);
  const initial = useRef({ recipe, seed, engineVersion }).current;
  const guard = useUnsavedChangesGuard(
    recipe !== initial.recipe || seed !== initial.seed || engineVersion !== initial.engineVersion
  );
  const flipbook = searchParams.get('flipbook') === '1' && threadFrames.length > 0;
  const [flipbookFrame, setFlipbookFrame] = useState<{
    frame: (typeof threadFrames)[number];
    index: number;
  } | null>(() => (flipbook && threadFrames[0] ? { frame: threadFrames[0], index: 0 } : null));
  const [onionSkin, setOnionSkin] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [exportReady, setExportReady] = useState<ReadyExport | null>(null);
  const flipbookReturnFocus = useRef<HTMLElement | null>(null);
  const [forcedIssues, setForcedIssues] = useState<LabIssue[] | null>(null);
  const [forcedError, setForcedError] = useState<string | null>(null);
  const [, bumpHistory] = useReducer((value: number) => value + 1, 0);
  const visible = useMemo(
    () => (recipe ? visibleRecipe(recipe, hidden, swatchHidden) : null),
    [recipe, hidden, swatchHidden]
  );
  const allHidden = Boolean(recipe) && (visible?.recipe.layers.length ?? 0) === 0;
  const preview = useLabPreview(
    startOpen || allHidden ? null : (visible?.recipe ?? null),
    seed,
    engineVersion
  );
  useEffect(() => {
    if (preview.ready) rememberSvg(preview.svg);
  }, [preview.ready, preview.svg, rememberSvg]);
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

  function currentSnapshot(): LabHistorySnapshot | null {
    if (!recipe) return null;
    return {
      recipe,
      seed,
      engineVersion,
      layerKeys,
      hidden,
      swatchHidden,
      selectedLayerKey
    };
  }

  function recordChange(coalesceKey?: string | null) {
    const snapshot = currentSnapshot();
    if (!snapshot) return;
    history.push(snapshot, { coalesceKey: coalesceKey ?? null });
    bumpHistory();
  }

  function applySnapshot(snapshot: LabHistorySnapshot) {
    clearForced();
    setRecipe(snapshot.recipe);
    setSeed(snapshot.seed);
    setEngineVersion(snapshot.engineVersion);
    setLayerKeys(snapshot.layerKeys);
    setHidden(snapshot.hidden);
    setSwatchHidden(snapshot.swatchHidden);
    setSelectedLayerKey(snapshot.selectedLayerKey);
    bumpHistory();
  }

  function undo() {
    const snapshot = currentSnapshot();
    if (!snapshot) return;
    const previous = history.undo(snapshot);
    if (previous) applySnapshot(previous);
  }

  function redo() {
    const snapshot = currentSnapshot();
    if (!snapshot) return;
    const next = history.redo(snapshot);
    if (next) applySnapshot(next);
  }

  function startCanvas(imageUri?: string) {
    history.clear();
    bumpHistory();
    const next = blankRecipe();
    next.name = 'Untitled Roll';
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
    setSwatchHidden(Array.from({ length: next.layers.length }, blankLayerSwatchHidden));
    setEngineVersion(ENGINE_VERSION);
    setSeed(nextSeed);
    setStartOpen(false);
  }

  /** Keep the perpendicular key/hidden arrays the same length as the edited recipe. */
  function applyRecipe(
    next: RecipeDraft,
    coalesceKey: string | null = 'recipe',
    options: { record?: boolean } = {}
  ) {
    if (options.record !== false) recordChange(coalesceKey);
    const nextKeys = resizeKeys(layerKeys, next.layers.length);
    clearForced();
    setRecipe(next);
    setLayerKeys(nextKeys);
    setSelectedLayerKey((key) =>
      key && key !== OVERALL && !nextKeys.includes(key) ? (nextKeys[0] ?? null) : key
    );
    setHidden((values) => resizeHidden(values, next.layers.length));
    setSwatchHidden((values) => resizeSwatchHidden(values, next.layers.length));
  }

  function setLayerAt(index: number, layer: LayerDraft) {
    if (!recipe) return;
    const key = layerKeys[index] ?? `layer-${index}`;
    recordChange(`layer:${key}`);
    clearForced();
    setRecipe(
      editRecipe(recipe, (draft) => {
        if (index < 0) {
          if (Object.keys(layer.designs).length) draft.designs = layer.designs;
          else delete draft.designs;
        } else {
          updateGridFrame(recipe.layers[index], layer, recipe.canvas);
          draft.layers[index] = layer;
          if (recipe.layers[index].name !== layer.name)
            draft.layers = remapLayers(
              recipe,
              draft.layers,
              draft.layers.map((_, i) => i)
            ).layers;
        }
      })
    );
  }

  function moveLayerTo(from: number, to: number) {
    if (!recipe) return;
    const next = moveLayer(recipe, from, to);
    if (next === recipe) return;
    recordChange(null);
    clearForced();
    setRecipe(next);
    setLayerKeys((keys) => moveAt(keys, from, to));
    setHidden((values) => moveAt(values, from, to));
    setSwatchHidden((values) => moveAt(values, from, to));
  }

  function duplicateLayerAt(index: number): boolean {
    if (!recipe) return false;
    const next = duplicateLayer(recipe, index);
    if (next === recipe) return false;
    recordChange(null);
    clearForced();
    setRecipe(next);
    setLayerKeys((keys) => insertAt(keys, index + 1, crypto.randomUUID()));
    // A duplicate starts visible even when the original is hidden.
    setHidden((values) => insertAt(values, index + 1, false));
    setSwatchHidden((values) =>
      insertAt(values, index + 1, cloneLayerSwatchHidden(values[index] ?? blankLayerSwatchHidden()))
    );
    return true;
  }

  function deleteLayerAt(index: number) {
    if (!recipe) return;
    const next = deleteLayer(recipe, index);
    if (next === recipe) return;
    recordChange(null);
    const nextKeys = removeAt(layerKeys, index);
    clearForced();
    setRecipe(next);
    setLayerKeys(nextKeys);
    setSelectedLayerKey((key) => (key === layerKeys[index] ? (nextKeys[0] ?? null) : key));
    setHidden((values) => removeAt(values, index));
    setSwatchHidden((values) => removeAt(values, index));
  }

  function addNewLayer() {
    if (!recipe) return;
    const next = addLayer(recipe);
    if (next === recipe) return;
    recordChange(null);
    clearForced();
    setRecipe(next);
    setLayerKeys((keys) => [...keys, crypto.randomUUID()]);
    setHidden((values) => [...values, false]);
    setSwatchHidden((values) => [...values, blankLayerSwatchHidden()]);
  }

  function toggleLayerHidden(index: number) {
    recordChange(null);
    clearForced();
    setHidden((values) => toggleHidden(values, index));
  }

  function setLayerSwatchHidden(index: number, field: SwatchField, hidden: boolean[]) {
    if (!recipe) return;
    const current = swatchHidden[index]?.[field] ?? [];
    if (
      current.length === hidden.length &&
      current.every((value, itemIndex) => value === hidden[itemIndex])
    ) {
      return;
    }
    const key = layerKeys[index] ?? `layer-${index}`;
    recordChange(`layer:${key}`);
    clearForced();
    setSwatchHidden((values) => setSwatchHiddenField(values, index, field, hidden));
  }

  function pasteLayer(layer: LayerDraft, afterIndex: number | null) {
    if (!recipe) return;
    recordChange(null);
    const next = insertPastedLayer(recipe, layer, afterIndex);
    const insertIndex = afterIndex === null ? recipe.layers.length : afterIndex + 1;
    const newKey = crypto.randomUUID();
    clearForced();
    setRecipe(next);
    setLayerKeys((keys) => insertAt(keys, insertIndex, newKey));
    setHidden((values) => insertAt(values, insertIndex, false));
    setSwatchHidden((values) => insertAt(values, insertIndex, blankLayerSwatchHidden()));
    setSelectedLayerKey(newKey);
  }

  function pasteRecipe(next: RecipeDraft) {
    recordChange(null);
    applyRecipe(next, null, { record: false });
    setSwatchHidden(Array.from({ length: next.layers.length }, blankLayerSwatchHidden));
  }

  function copyLayerAt(index: number) {
    if (!recipe) return;
    const layer = recipe.layers[index];
    if (!layer) return;
    const text = serializeLabClipboard('layer', engineVersion, layer);
    rememberLabClipboard(text);
    void navigator.clipboard
      .writeText(text)
      .then(() => toast.success('Layer copied'))
      .catch(() => toast.error('Could not copy to the clipboard.'));
  }

  function pasteAt(index: number) {
    if (!recipe) return;
    // Temporarily select this row so paste inserts after it.
    const previousKey = selectedLayerKey;
    setSelectedLayerKey(layerKeys[index] ?? null);
    void pasteLabClipboard({
      recipe,
      selectedLayerKey: layerKeys[index] ?? null,
      selectedLayerIndex: index,
      onPasteLayer: pasteLayer,
      onPasteRecipe: (next) => {
        setSelectedLayerKey(previousKey);
        pasteRecipe(next);
      }
    }).then((ok) => {
      if (!ok) setSelectedLayerKey(previousKey);
    });
  }

  async function persist(nextSeed: string) {
    if (!recipe) return;
    const name = recipe.name?.trim() || (parentRollId ? 'Untitled Roll' : fallbackName);
    const namedRecipe = { ...recipe, name };
    const saveParentId = parentRollIdForLabSave({
      sourceKind: source?.kind,
      sourceName: source?.name,
      savedName: name,
      parentRollId
    });
    setPending(true);
    setSaveError(null);
    try {
      const parsed = parseLabDraft(namedRecipe);
      // PNG decoding and high-density rendering happen on the server.
      if (!hasLabImage(recipe) && recipeItemCount(parsed) <= LAB_INLINE_SVG_ITEM_CEILING) {
        generate(parsed, nextSeed, engineVersion);
      }
      clearForced();
      const response = await fetch('/api/rolls', {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({
          recipe: namedRecipe,
          seed: nextSeed,
          engineVersion,
          ...(saveParentId ? { parentRollId: saveParentId } : {}),
          name
        })
      });
      const body = (await response.json()) as {
        message?: string;
        issues?: LabIssue[];
        roll?: { id: string };
        created?: boolean;
      };
      if (!response.ok || !body.roll?.id) {
        const failure = describeSaveFailure(body);
        setSaveError(failure.message);
        setForcedIssues(failure.issues.length > 0 ? failure.issues : null);
        if (failure.focus) {
          focusControl({ key: 'name', label: 'Name', path: 'name' });
        }
        return;
      }
      if (body.created === false) {
        toast.message('Nothing new was added', {
          description: 'This frame already matches the latest saved still in the thread.'
        });
        setParentRollId(body.roll.id);
        return;
      }
      toastSavedArtwork('Roll', 'Rolls', `/rolls/${body.roll.id}`);
      setParentRollId(body.roll.id);
      preserveLabHistoryAcrossNavigation();
      const keepFlipbook = searchParams.get('flipbook') === '1';
      const target = `/lab?rollId=${body.roll.id}${keepFlipbook ? '&flipbook=1' : ''}`;
      guard.submitAction(() => navigate(target));
    } catch (caught) {
      if (caught instanceof TypeError || caught instanceof SyntaxError)
        setSaveError('Could not save. Try again.');
      else noteFailure(caught);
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
  const pieceTitle = recipe?.name || source?.name || 'Lab';
  const flipbookExportTarget =
    flipbook && flipbookFrame
      ? flipbookStillExportTarget(flipbookFrame.frame, {
          index: flipbookFrame.index,
          count: threadFrames.length,
          title: pieceTitle
        })
      : null;
  const exportTarget = flipbookExportTarget ?? labExportTarget;

  function saveRoll(reroll = false) {
    if (!labExportTarget || pending) return;
    const nextSeed = reroll ? newSeed() : seed;
    if (reroll) setSeed(nextSeed);
    void persist(nextSeed);
  }

  useLabDocumentHotkeys({
    onSaveRoll: saveRoll,
    enabled: !startOpen && viewingRoll === null,
    paletteEnabled: !startOpen && !flipbook && viewingRoll === null,
    paletteOpen: composerOpen,
    onOpenPalette: () => setComposerOpen(true),
    canUndo: history.canUndo(),
    canRedo: history.canRedo(),
    onUndo: undo,
    onRedo: redo,
    recipe,
    seed,
    engineVersion,
    selectedLayerKey: selectedLayerKey === OVERALL ? null : selectedLayerKey,
    layerKeys,
    selectedLayerIndex,
    exportTarget,
    exportPending: pending,
    onExportReady: setExportReady,
    onDuplicateLayer: duplicateLayerAt,
    onPasteLayer: pasteLayer,
    onPasteRecipe: pasteRecipe
  });

  const controls = (
    <LabControls
      scope={scope}
      onScopeChange={setScope}
      recipe={recipe}
      seed={seed}
      engineVersion={engineVersion}
      issues={issues}
      error={error}
      saveError={saveError}
      pending={pending}
      canSave={fullValid && seed !== '' && !pending}
      canExport={Boolean(exportTarget) && !pending}
      exportTarget={exportTarget}
      layerKeys={layerKeys}
      hidden={hidden}
      swatchHidden={swatchHidden}
      inspector={{ selectedKey: selectedLayerKey, openSections }}
      onSelectLayer={setSelectedLayerKey}
      onSectionToggle={(section, open) =>
        setOpenSections((current) => (current[section] === open ? current : { ...current, [section]: open }))
      }
      onRecipe={(next) => {
        if (
          recipe &&
          (recipe.canvas.width !== next.canvas.width || recipe.canvas.height !== next.canvas.height)
        )
          next.layers.forEach((layer, i) => {
            const old = recipe.layers[i];
            if (
              old?.designs.layout?.style === 'grid' &&
              old.frame &&
              JSON.stringify(old) === JSON.stringify(layer)
            )
              updateGridFrame(old, layer, recipe.canvas, next.canvas);
          });
        applyRecipe(next);
      }}
      onLayerChange={setLayerAt}
      onSwatchHiddenChange={setLayerSwatchHidden}
      onToggleLayerHidden={toggleLayerHidden}
      onDuplicateLayer={duplicateLayerAt}
      onCopyLayer={copyLayerAt}
      onPasteAt={pasteAt}
      onMoveLayer={moveLayerTo}
      onDeleteLayer={deleteLayerAt}
      onAddLayer={addNewLayer}
      onSeed={(next) => {
        recordChange('seed');
        clearForced();
        setSeed(next);
      }}
      onEngine={(next) => {
        recordChange(null);
        clearForced();
        setEngineVersion(next);
      }}
      onDice={() => {
        recordChange(null);
        clearForced();
        setSeed(newSeed());
      }}
      onSave={() => saveRoll()}
      onReroll={() => saveRoll(true)}
    />
  );

  const title = pieceTitle;
  const focusedIndex = threadFrames.findIndex((frame) => frame.id === source?.parentRollId);
  const neighbours = frameNeighbours(threadFrames, focusedIndex);
  const savedRoll =
    source?.kind === 'roll' && source.parentRollId
      ? { id: source.parentRollId, recipe: source.name, seed: source.seed }
      : null;
  const savedRolls = threadFrames.length
    ? threadFrames.map((frame) => (frame.id === savedRoll?.id ? savedRoll : frame))
    : savedRoll
      ? [savedRoll]
      : [];
  const onionSkinToggle = (
    <OnionSkinToggle pressed={onionSkin} onToggle={() => setOnionSkin((value) => !value)} />
  );

  function openFlipbook() {
    flipbookReturnFocus.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const next = new URLSearchParams(searchParams);
    next.set('flipbook', '1');
    guard.submitAction(() => setSearchParams(next));
  }

  function closeFlipbook() {
    if (!searchParams.has('flipbook')) return;
    const next = new URLSearchParams(searchParams);
    next.delete('flipbook');
    const returnFocus = flipbookReturnFocus.current;
    flipbookReturnFocus.current = null;
    guard.submitAction(() => {
      setSearchParams(next, { replace: true });
      queueMicrotask(() => returnFocus?.focus());
    });
  }

  return (
    <EditorLayout
      staging={staging}
      layout={layout}
      className={className}
      title={startOpen ? <span className="page-title">Lab</span> : undefined}
      right={!startOpen && panel === 'dock' ? controls : undefined}
    >
      {guard.dialog}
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
              onClose={() => {
                setFlipbookFrame(null);
                closeFlipbook();
              }}
              onExpand={setViewingRoll}
              onFrameChange={(frame, index) => setFlipbookFrame({ frame, index })}
              onAddFrame={() => saveRoll(true)}
              addFramePending={pending}
              onionSkin={onionSkin}
              onionSkinToggle={onionSkinToggle}
            />
          ) : (
            <>
              <LabStage
                rollAction={savedRoll ? <RollViewerButton roll={savedRoll} onOpen={setViewingRoll} /> : null}
                onOpenPiece={() => {
                  setScope('piece');
                  window.dispatchEvent(new Event(APP_PANELS_OPEN_DETAILS_EVENT));
                }}
                title={title}
                svg={
                  recipe
                    ? (preview.svg ?? (source?.kind === 'preset' && preview.pending ? previousSvg : null))
                    : null
                }
                rasterSrc={recipe ? preview.rasterSrc : null}
                pending={preview.pending || switchingPreset}
                error={error}
                width={width}
                height={height}
                allHidden={allHidden}
                onionSkin={onionSkin ? neighbours : undefined}
                onionSkinToggle={neighbours.previous || neighbours.next ? onionSkinToggle : undefined}
                action={
                  <LabHeaderActions
                    canUndo={history.canUndo()}
                    canRedo={history.canRedo()}
                    onUndo={undo}
                    onRedo={redo}
                    onOpenComposer={() => setComposerOpen(true)}
                    onNew={() => setStartOpen(true)}
                    newAsLink={Boolean(source || open.error)}
                    pending={pending}
                    presets={open.presets}
                    hasThread={threadFrames.length > 0}
                    onPlayThread={openFlipbook}
                  />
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
                onFocusTarget={focusControl}
              />
            </>
          )}
          {panel === 'flow' ? <div className="min-w-0 border-t">{controls}</div> : null}
        </div>
      )}
      <RollViewer rolls={savedRolls} openId={viewingRoll} onOpenChange={setViewingRoll} />
      <ExportReadySheet
        ready={exportReady}
        onOpenChange={(open) => {
          if (!open) setExportReady(null);
        }}
      />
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
  const [previousSvg, rememberSvg] = useState<string | null>(null);
  const historyRef = useRef(createLabHistory());
  const prevSourceKeyRef = useRef(sourceKey);

  if (prevSourceKeyRef.current !== sourceKey) {
    if (!consumePreserveLabHistory()) {
      historyRef.current = createLabHistory();
    }
    prevSourceKeyRef.current = sourceKey;
  }

  return (
    <LabSession
      previousSvg={previousSvg}
      rememberSvg={rememberSvg}
      key={sourceKey}
      open={open}
      staging={staging}
      layout={layout}
      className={className}
      panel={panel}
      history={historyRef.current}
    />
  );
}

// Grid centres include the frame endpoints. A triangle reaches side / sqrt(3)
// plus one mitered stroke width. Stroke-fit removes ≥1.65 widths from the
// side, so 0.61 covers every rotation until the triangle collapses.
function gridFrame(canvas: RecipeDraft['canvas'], layer: LayerDraft) {
  const width = Number(canvas.width);
  const height = Number(canvas.height);
  const size = layer.designs.size;
  if (!size) return;
  const basis = size.basis === 'canvas-height' ? height : width;
  const side = Number(size.max) * (size.format === 'pixel' ? 1 : basis / 100);
  const inset = Math.ceil(side * 0.61);
  if (!(inset > 0 && 2 * inset < Math.min(width, height))) return;
  return {
    format: 'pixel' as const,
    x: inset,
    y: inset,
    width: width - 2 * inset,
    height: height - 2 * inset
  };
}

export function updateGridFrame(
  previous: LayerDraft,
  next: LayerDraft,
  canvas: RecipeDraft['canvas'],
  nextCanvas = canvas
) {
  if (previous.designs.layout?.style !== 'grid') {
    if (!next.frame && next.designs.layout?.style === 'grid') {
      const frame = gridFrame(nextCanvas, next);
      if (frame) next.frame = frame;
    }
    return;
  }
  // Only resize or remove our own default. Size and placement edits are explicit.
  const frame = previous.frame;
  const expected = gridFrame(canvas, previous);
  if (
    !frame ||
    !expected ||
    frame.format !== expected.format ||
    frame.x !== expected.x ||
    frame.y !== expected.y ||
    frame.width !== expected.width ||
    frame.height !== expected.height
  )
    return;
  if (next.designs.layout?.style !== 'grid') delete next.frame;
  else if (canvas.width !== nextCanvas.width || canvas.height !== nextCanvas.height) {
    const resized = gridFrame(nextCanvas, next);
    if (resized) next.frame = resized;
  }
}
