import {
  ENGINE_VERSION,
  generate,
  newSeed,
  parseRecipe,
  RecipeError
} from '@canvas-sketch-vibe/triangle-core';
import type { LabIssue, LabOpen } from '@shared/rolls/lab';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import type { AppPanelsLayout } from '@/components/layout/app-panels';
import { RollsShell } from '@/features/rolls/components/rolls-shell';
import { LabControls } from './lab-controls';
import { asDraft, blankRecipe, type RecipeDraft } from './lab-draft';
import { LabStage } from './lab-stage';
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
  const source = open.source;
  const [recipe, setRecipe] = useState<RecipeDraft | null>(() =>
    source ? asDraft(source.recipe) : blankRecipe()
  );
  const [seed, setSeed] = useState(source?.seed ?? '');
  const [engineVersion, setEngineVersion] = useState(source?.engineVersion ?? ENGINE_VERSION);
  const [parentRollId, setParentRollId] = useState<string | null>(source?.parentRollId ?? null);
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
      generate(parsed, nextSeed, engineVersion);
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
        <LabStage
          title={recipe?.name || source?.name || 'Lab'}
          svg={recipe ? preview.svg : null}
          error={error}
          width={width}
          height={height}
        />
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
