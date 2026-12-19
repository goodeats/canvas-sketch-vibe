import type { LabIssue } from '@shared/rolls/lab';
import { Copy, Dices, Download, Repeat2, Save } from 'lucide-react';
import { useId, useState } from 'react';
import { IconButton } from '@/components/ui/icon-button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { SectionHeader } from '@/components/ui/section-header';
import type { ExportTarget } from '@/features/export/build-export-request';
import { ExportSheet } from '@/features/export/export-sheet';
import { AspectPresets } from './controls/aspect-presets';
import { ColorField, Field, NumberField } from './controls/field-helpers';
import { LabEnginePicker } from './controls/lab-engine-picker';
import type { LabInspectorState, LayerSection } from './controls/layer-fields';
import { LayerList } from './controls/layer-list';
import { RecipeJsonPane } from './controls/recipe-json-pane';
import { editRecipe, type LayerDraft, type RecipeDraft } from './lab-draft';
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
  layerKeys,
  hidden,
  inspector,
  onSelectLayer,
  onSectionToggle,
  onRecipe,
  onLayerChange,
  onToggleLayerHidden,
  onDuplicateLayer,
  onCopyLayer,
  onPasteAt,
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
  layerKeys: string[];
  hidden: boolean[];
  inspector: LabInspectorState;
  onSelectLayer: (key: string | null) => void;
  onSectionToggle: (section: LayerSection, open: boolean) => void;
  onRecipe: (recipe: RecipeDraft) => void;
  onLayerChange: (index: number, layer: LayerDraft) => void;
  onToggleLayerHidden: (index: number) => void;
  onDuplicateLayer: (index: number) => void;
  onCopyLayer: (index: number) => void;
  onPasteAt: (index: number) => void;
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
  const [exportOpen, setExportOpen] = useState(false);
  const seedId = useId();
  const saveHelpId = useId();
  const editing = recipe !== null;

  return (
    <div className="lab-controls flex min-w-0 flex-col">
      {editing ? (
        <div className="sticky top-0 z-10 flex flex-col gap-1.5 border-b border-hairline bg-surface-raised/95 px-3 py-2 backdrop-blur-md">
          <div className="flex gap-1.5">
            <IconButton
              variant="default"
              className="lab-inspector-action flex-1"
              label="Save as roll"
              aria-describedby={saveHelpId}
              disabled={!canSave || pending}
              onClick={onSave}
            >
              <Save aria-hidden="true" />
              <span className="lab-inspector-action-label">Save</span>
            </IconButton>
            <IconButton
              variant="outline"
              className="lab-inspector-action flex-1"
              label="Re-roll"
              aria-describedby={saveHelpId}
              disabled={!canSave || pending}
              onClick={onReroll}
            >
              <Repeat2 aria-hidden="true" />
              <span className="lab-inspector-action-label">Re-roll</span>
            </IconButton>
            <IconButton
              variant="outline"
              className="lab-inspector-action flex-1"
              label="Export"
              aria-haspopup="dialog"
              disabled={!exportTarget || !canExport}
              onClick={() => setExportOpen(true)}
            >
              <Download aria-hidden="true" />
              <span className="lab-inspector-action-label">Export</span>
            </IconButton>
          </div>
          <p id={saveHelpId} className="sr-only">
            Save keeps this seed. Re-roll saves with a new seed.
          </p>
          <div className="flex min-w-0 items-center gap-1.5" data-lab-path="seed">
            <Label htmlFor={seedId}>Seed</Label>
            <Input
              id={seedId}
              density="touch"
              autoComplete="off"
              spellCheck={false}
              className="min-w-0 flex-1 font-mono tabular-nums"
              value={seed}
              onChange={(event) => onSeed(event.target.value)}
            />
            <IconButton variant="outline" className="lab-inspector-action" label="New seed" onClick={onDice}>
              <Dices aria-hidden="true" />
              <span className="lab-inspector-action-label">New seed</span>
            </IconButton>
            <IconButton
              variant="outline"
              className="lab-inspector-action"
              label="Copy seed"
              onClick={() => {
                void navigator.clipboard.writeText(seed).then(() => {
                  setCopied(true);
                  window.setTimeout(() => setCopied(false), 1200);
                });
              }}
            >
              <Copy aria-hidden="true" />
              <span className="lab-inspector-action-label">Copy seed</span>
            </IconButton>
          </div>
          <p role="status" className="text-muted-foreground text-sm empty:sr-only">
            {pending ? 'Saving…' : copied ? 'Seed copied.' : ''}
          </p>
          {saveError ? (
            <p role="alert" className="text-destructive text-sm">
              {saveError}
            </p>
          ) : null}
        </div>
      ) : null}
      {exportTarget ? (
        <ExportSheet open={exportOpen} onOpenChange={setExportOpen} target={exportTarget} />
      ) : null}
      <div className="flex min-w-0 flex-col gap-4 p-3 pb-8">
        {editing ? (
          <>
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
          </>
        ) : null}
        {editing && recipe ? (
          <>
            <LayerList
              recipe={recipe}
              layerKeys={layerKeys}
              hidden={hidden}
              inspector={inspector}
              onSelectLayer={onSelectLayer}
              onSectionToggle={onSectionToggle}
              engineVersion={engineVersion}
              recipeName={typeof recipe.name === 'string' ? recipe.name : null}
              issues={issues}
              onLayerChange={onLayerChange}
              onToggleHidden={onToggleLayerHidden}
              onDuplicate={onDuplicateLayer}
              onCopyLayer={onCopyLayer}
              onPasteAt={onPasteAt}
              onMove={onMoveLayer}
              onDelete={onDeleteLayer}
              onAdd={onAddLayer}
            />
            <section className="flex min-w-0 flex-col gap-3" aria-label="Canvas" data-lab-path="canvas">
              <SectionHeader title="Canvas" />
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
            <LabEnginePicker
              engineVersion={engineVersion}
              recipe={recipe}
              issues={issues}
              onEngine={onEngine}
            />
            <RecipeJsonPane recipe={recipe} issues={issues} onRecipe={onRecipe} />
          </>
        ) : null}
      </div>
    </div>
  );
}
