import {
  ENGINE_VERSION,
  generate,
  newSeed,
  parseRecipe,
  RecipeError
} from '@canvas-sketch-vibe/triangle-core';
import type { LabIssue, LabOpen } from '@shared/rolls/lab';
import { Play } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import type { AppPanelsLayout } from '@/components/layout/app-panels';
import { Button } from '@/components/ui/button';
import { downloadExport, toastExportSuccess } from '@/features/export/download-export';
import { loadExportPreset } from '@/features/export/use-export-preset';
import { RollsShell } from '@/features/rolls/components/rolls-shell';
import { LabControls } from './lab-controls';
import { asDraft, blankRecipe, type RecipeDraft } from './lab-draft';
import { LAB_LIVE_PREVIEW_ITEM_CEILING, recipeItemCount } from './lab-item-estimate';
import { LabStage } from './lab-stage';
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
  const [recipe, setRecipe] = useState<RecipeDraft | null>(() =>
    source ? asDraft(source.recipe) : blankRecipe()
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
  const preview = useLabPreview(recipe ?? { schemaVersion: 1 }, seed, engineVersion);
  const issues = forcedIssues ?? preview.issues;
  const error = forcedError ?? preview.error ?? open.error;
  const width = typeof recipe?.canvas.width === 'number' ? recipe.canvas.width : 1;
  const height = typeof recipe?.canvas.height === 'number' ? recipe.canvas.height : 1;

  function noteFailure(caught: unknown) {
    const failed = issuesOf(caught);
    setForcedIssues(failed.issues);
    setForcedError(failed.message);
  }

  function clearForced() {
    setForcedIssues(null);
    setForcedError(null);
  }

  async function persist(nextSeed: string) {
    if (!recipe) return;
    setPending(true);
    setSaveError(null);
    try {
      const parsed = parseRecipe(recipe);
      // Over the live-preview ceiling the client render is too large; the server re-validates and renders.
      if (recipeItemCount(parsed) <= LAB_LIVE_PREVIEW_ITEM_CEILING) {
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
        setSaveError(body.message ?? 'Could not save.');
        if (body.issues?.length) setForcedIssues(body.issues);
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
    recipe && preview.ready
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
  }, [labExportTarget, pending]);

  const controls = (
    <LabControls
      recipe={recipe}
      seed={seed}
      engineVersion={engineVersion}
      issues={issues}
      error={error}
      saveError={saveError}
      pending={pending}
      canSave={Boolean(recipe) && preview.ready && !pending}
      canExport={Boolean(labExportTarget) && !pending}
      overCeiling={preview.overCeiling}
      exportTarget={labExportTarget}
      presets={open.presets}
      recipes={open.recipes}
      onRecipe={(next) => {
        clearForced();
        setRecipe(next);
      }}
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
    <RollsShell
      section="lab"
      starred={false}
      staging={staging}
      layout={layout}
      defaultRightOpen
      className={className}
      right={panel === 'dock' ? controls : undefined}
    >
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
          <LabStage
            title={title}
            svg={recipe ? preview.svg : null}
            error={error}
            width={width}
            height={height}
            onionSkin={onionSkin ? neighbours : undefined}
            onionSkinToggle={neighbours.previous || neighbours.next ? onionSkinToggle : undefined}
            action={
              threadFrames.length > 0 ? (
                <Button type="button" variant="outline" className="min-h-11 shrink-0" onClick={openFlipbook}>
                  <Play />
                  Play thread
                </Button>
              ) : undefined
            }
          />
        )}
        {panel === 'flow' ? <div className="min-w-0 border-t">{controls}</div> : null}
      </div>
    </RollsShell>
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
