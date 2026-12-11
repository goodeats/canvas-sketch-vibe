import { RELEASED_ENGINE_VERSIONS } from '@canvas-sketch-vibe/triangle-core';
import type { StoredRecipeOption } from '@shared/rolls/feed';
import type { LabIssue, LabPresetOption } from '@shared/rolls/lab';
import { Copy, Dices } from 'lucide-react';
import { useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { ExportTarget } from '@/features/export/build-export-request';
import { ExportSheetTrigger } from '@/features/export/export-sheet';
import { AspectPresets } from './controls/aspect-presets';
import { ColorField, Field, NumberField, SelectField } from './controls/field-helpers';
import { LayerList } from './controls/layer-list';
import { OpenList } from './controls/open-list';
import { RecipeJsonPane } from './controls/recipe-json-pane';
import { blankRecipe, editRecipe, type LayerDraft, type RecipeDraft } from './lab-draft';
import type { LivePreviewCeiling } from './lab-item-estimate';

const formatCount = new Intl.NumberFormat('en-US');

export function LabControls({
  recipe,
  seed,
  engineVersion,
  issues,
  error,
  saveError,
  pending,
  canSave,
  canExport,
  overCeiling,
  exportTarget,
  presets,
  recipes,
  layerKeys,
  hidden,
  onRecipe,
  onLayerChange,
  onToggleLayerHidden,
  onDuplicateLayer,
  onMoveLayer,
  onDeleteLayer,
  onAddLayer,
  onSeed,
  onEngine,
  onDice,
  onSave,
  onReroll
}: {
  recipe: RecipeDraft | null;
  seed: string;
  engineVersion: string;
  issues: LabIssue[];
  error: string | null;
  saveError: string | null;
  pending: boolean;
  canSave: boolean;
  canExport: boolean;
  overCeiling: LivePreviewCeiling | null;
  exportTarget: Extract<ExportTarget, { kind: 'lab' }> | null;
  presets: LabPresetOption[];
  recipes: StoredRecipeOption[];
  layerKeys: string[];
  hidden: boolean[];
  onRecipe: (recipe: RecipeDraft) => void;
  onLayerChange: (index: number, layer: LayerDraft) => void;
  onToggleLayerHidden: (index: number) => void;
  onDuplicateLayer: (index: number) => void;
  onMoveLayer: (from: number, to: number) => void;
  onDeleteLayer: (index: number) => void;
  onAddLayer: () => void;
  onSeed: (seed: string) => void;
  onEngine: (engineVersion: string) => void;
  onDice: () => void;
  onSave: () => void;
  onReroll: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const seedId = useId();
  const editing = recipe !== null;

  return (
    <div className="lab-controls flex min-w-0 flex-col">
      {editing ? (
        <div className="sticky top-0 z-10 flex flex-col gap-3 border-b bg-background/95 p-3 backdrop-blur">
          <div className="flex gap-2">
            <Button type="button" className="min-h-11 flex-1" disabled={!canSave || pending} onClick={onSave}>
              Save as roll
            </Button>
            <Button
              type="button"
              variant="outline"
              className="min-h-11 flex-1"
              disabled={!canSave || pending}
              onClick={onReroll}
            >
              Re-roll
            </Button>
          </div>
          {exportTarget && canExport ? (
            <ExportSheetTrigger className="min-h-11 w-full" target={exportTarget} label="Export" />
          ) : (
            <Button type="button" variant="outline" className="min-h-11 w-full" disabled>
              Export
            </Button>
          )}
          <div className="flex min-w-0 gap-2">
            <div className="min-w-0 flex-1" data-lab-path="seed">
              <Label htmlFor={seedId} className="sr-only">
                Seed
              </Label>
              <Input
                id={seedId}
                autoComplete="off"
                spellCheck={false}
                className="min-h-11 font-mono text-base tabular-nums"
                value={seed}
                onChange={(event) => onSeed(event.target.value)}
              />
            </div>
            <Button
              type="button"
              variant="outline"
              className="size-11"
              aria-label="New seed"
              onClick={onDice}
            >
              <Dices />
            </Button>
            <Button
              type="button"
              variant="outline"
              className="size-11"
              aria-label="Copy seed"
              onClick={() => {
                void navigator.clipboard.writeText(seed).then(() => {
                  setCopied(true);
                  window.setTimeout(() => setCopied(false), 1200);
                });
              }}
            >
              <Copy />
            </Button>
          </div>
          <p role="status" className="text-muted-foreground text-sm">
            {pending ? 'Saving…' : copied ? 'Seed copied.' : ''}
          </p>
          {saveError ? (
            <p role="alert" className="text-destructive text-sm">
              {saveError}
            </p>
          ) : null}
          {error ? (
            <p role="alert" className="max-h-24 overflow-auto whitespace-pre-wrap text-destructive text-sm">
              {error}
            </p>
          ) : null}
          {overCeiling ? (
            <p role="status" className="text-muted-foreground text-sm">
              This recipe has about {formatCount.format(overCeiling.items)} items, which is above the live
              preview limit of {formatCount.format(overCeiling.ceiling)}. Use Export (server PNG) to see it.
            </p>
          ) : null}
        </div>
      ) : null}
      <div className="flex min-w-0 flex-col gap-4 p-3 pb-8">
        {editing && recipe ? (
          <>
            <section className="flex min-w-0 flex-col gap-3" aria-label="Canvas" data-lab-path="canvas">
              <h2 className="font-medium text-sm">Canvas</h2>
              <AspectPresets
                width={recipe.canvas.width}
                height={recipe.canvas.height}
                onPick={(aspect) =>
                  onRecipe(
                    editRecipe(recipe, (draft) => {
                      draft.canvas.width = aspect.width;
                      draft.canvas.height = aspect.height;
                    })
                  )
                }
              />
              <Field label="Name" path="name" issues={issues}>
                {(id, invalid) => (
                  <Input
                    id={id}
                    autoComplete="off"
                    aria-invalid={invalid || undefined}
                    className="min-h-11 text-base"
                    value={recipe.name ?? ''}
                    onChange={(event) =>
                      onRecipe(
                        editRecipe(recipe, (draft) => {
                          if (event.target.value === '') delete draft.name;
                          else draft.name = event.target.value;
                        })
                      )
                    }
                  />
                )}
              </Field>
              <div className="grid min-w-0 grid-cols-2 gap-2">
                <NumberField
                  label="Canvas width"
                  path="canvas.width"
                  value={recipe.canvas.width}
                  issues={issues}
                  onChange={(value) =>
                    onRecipe(
                      editRecipe(recipe, (draft) => {
                        draft.canvas.width = value;
                      })
                    )
                  }
                />
                <NumberField
                  label="Canvas height"
                  path="canvas.height"
                  value={recipe.canvas.height}
                  issues={issues}
                  onChange={(value) =>
                    onRecipe(
                      editRecipe(recipe, (draft) => {
                        draft.canvas.height = value;
                      })
                    )
                  }
                />
              </div>
              <ColorField
                label="Background"
                path="canvas.background"
                value={recipe.canvas.background}
                issues={issues}
                onChange={(value) =>
                  onRecipe(
                    editRecipe(recipe, (draft) => {
                      draft.canvas.background = value;
                    })
                  )
                }
              />
            </section>
            <SelectField
              label="Engine"
              path="engineVersion"
              value={engineVersion}
              issues={issues}
              options={RELEASED_ENGINE_VERSIONS.map((version) => ({ value: version, label: version }))}
              onChange={onEngine}
            />
            <LayerList
              recipe={recipe}
              layerKeys={layerKeys}
              hidden={hidden}
              engineVersion={engineVersion}
              recipeName={typeof recipe.name === 'string' ? recipe.name : null}
              issues={issues}
              onLayerChange={onLayerChange}
              onToggleHidden={onToggleLayerHidden}
              onDuplicate={onDuplicateLayer}
              onMove={onMoveLayer}
              onDelete={onDeleteLayer}
              onAdd={onAddLayer}
            />
            <RecipeJsonPane recipe={recipe} issues={issues} onRecipe={onRecipe} />
          </>
        ) : null}
        <OpenList presets={presets} recipes={recipes} onBlank={() => onRecipe(blankRecipe())} />
      </div>
    </div>
  );
}
