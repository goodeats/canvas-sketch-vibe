import type { LabIssue } from '@shared/rolls/lab';
import { Download, Repeat2, Save } from 'lucide-react';
import { useContext, useId, useLayoutEffect, useRef, useState } from 'react';
import { useAppPanelsPhoneLayout, WideControlsContext } from '@/components/layout/app-panels';
import { IconButton } from '@/components/ui/icon-button';
import { Input } from '@/components/ui/input';
import { SectionHeader } from '@/components/ui/section-header';
import { Tabs, TabsContent } from '@/components/ui/tabs';
import type { ExportTarget } from '@/features/export/build-export-request';
import { ExportSheet } from '@/features/export/export-sheet';
import {
  EXPORT_LABEL,
  REROLL_LABEL,
  REROLL_TOOLTIP,
  SAVE_REROLL_SR_HELP,
  SAVE_ROLL_LABEL,
  SAVE_ROLL_TOOLTIP
} from '@/lib/seed-copy';
import { AspectPresets } from './controls/aspect-presets';
import { ColorField, Field, NumberField } from './controls/field-helpers';
import { InspectorScopeTabs } from './controls/inspector-scope-tabs';
import { LabEnginePicker } from './controls/lab-engine-picker';
import type { LabInspectorState, LayerSection } from './controls/layer-fields';
import { LayerList } from './controls/layer-list';
import { RecipeJsonPane } from './controls/recipe-json-pane';
import { editRecipe, type LayerDraft, type RecipeDraft } from './lab-draft';
import type { InspectorScope } from './lab-focus-targets';
import { LabSeedControl } from './lab-seed-control';
import type { LayerSwatchHidden, SwatchField } from './lab-swatches';

export function LabControls({
  scope,
  onScopeChange,
  recipe,
  seed,
  engineVersion,
  issues,
  error,
  saveError,
  pending,
  canSave,
  canExport,
  exportTarget,
  layerKeys,
  hidden,
  swatchHidden,
  inspector,
  onSelectLayer,
  onSectionToggle,
  onRecipe,
  onLayerChange,
  onSwatchHiddenChange,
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
  scope: InspectorScope;
  onScopeChange: (scope: InspectorScope) => void;
  recipe: RecipeDraft | null;
  seed: string;
  engineVersion: string;
  issues: LabIssue[];
  error: string | null;
  saveError: string | null;
  pending: boolean;
  canSave: boolean;
  canExport: boolean;
  exportTarget: ExportTarget | null;
  layerKeys: string[];
  hidden: boolean[];
  swatchHidden: LayerSwatchHidden[];
  inspector: LabInspectorState;
  onSelectLayer: (key: string | null) => void;
  onSectionToggle: (section: LayerSection, open: boolean) => void;
  onRecipe: (recipe: RecipeDraft) => void;
  onLayerChange: (index: number, layer: LayerDraft) => void;
  onSwatchHiddenChange: (index: number, field: SwatchField, hidden: boolean[]) => void;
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
  const wide = useContext(WideControlsContext);
  const [layerPane, setLayerPane] = useState<HTMLDivElement | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  // Freeze the target when Export opens so flipbook playback cannot change it (PAT-510).
  const [exportCapture, setExportCapture] = useState<ExportTarget | null>(null);
  const saveHelpId = useId();
  const phone = useAppPanelsPhoneLayout();
  const editing = recipe !== null;
  const root = useRef<HTMLDivElement>(null);
  const previousScope = useRef(scope);
  useLayoutEffect(() => {
    if (scope !== previousScope.current) {
      root.current?.querySelector('.lab-inspector-body')?.scrollTo({ top: 0 });
    }
    previousScope.current = scope;
  }, [scope]);
  const nameProps = {
    value: recipe?.name ?? '',
    onChange: (event: React.ChangeEvent<HTMLInputElement>) => {
      if (!recipe) return;
      const value = event.currentTarget.value;
      onRecipe(
        editRecipe(recipe, (draft) => {
          if (value) draft.name = value;
          else delete draft.name;
        })
      );
    }
  };
  const actions = (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)_minmax(0,0.9fr)] gap-[var(--panel-space,0.5rem)]">
      <Input
        aria-label="Roll name"
        placeholder="Roll name"
        autoComplete="off"
        className="col-span-full min-h-11 min-w-0 text-base"
        {...nameProps}
      />

      <IconButton
        variant="default"
        className="lab-inspector-action min-w-0 w-full px-2"
        label={SAVE_ROLL_LABEL}
        tooltip={SAVE_ROLL_TOOLTIP}
        aria-describedby={saveHelpId}
        disabled={!canSave || pending}
        onClick={onSave}
      >
        <Save aria-hidden="true" />
        <span className="lab-inspector-action-label min-w-0 truncate">{SAVE_ROLL_LABEL}</span>
      </IconButton>
      <IconButton
        variant="outline"
        className="lab-inspector-action min-w-0 w-full px-2"
        label={REROLL_LABEL}
        tooltip={REROLL_TOOLTIP}
        aria-describedby={saveHelpId}
        disabled={!canSave || pending}
        onClick={onReroll}
      >
        <Repeat2 aria-hidden="true" />
        <span className="lab-inspector-action-label min-w-0 truncate">{REROLL_LABEL}</span>
      </IconButton>
      <IconButton
        variant="outline"
        className="lab-inspector-action min-w-0 w-full px-2"
        label="Export"
        aria-haspopup="dialog"
        disabled={!exportTarget || !canExport}
        onClick={() => {
          if (!exportTarget) return;
          setExportCapture(exportTarget);
          setExportOpen(true);
        }}
      >
        <Download aria-hidden="true" />
        <span className="lab-inspector-action-label min-w-0 truncate">{EXPORT_LABEL}</span>
      </IconButton>
    </div>
  );

  const sheetTarget = exportCapture ?? exportTarget;

  return (
    <Tabs
      ref={root}
      data-wide={wide || undefined}
      value={scope}
      onValueChange={(value) => {
        if (value === 'piece' || value === 'layers') onScopeChange(value);
      }}
      className="lab-controls h-full min-h-0 min-w-0 flex-col gap-0"
    >
      {editing ? (
        <div
          data-inspector-header
          className="flex max-h-[40dvh] shrink-0 flex-col gap-[var(--panel-space,0.5rem)] overflow-y-auto border-b border-hairline bg-surface-raised/95 px-3 py-2 backdrop-blur-md [&>*]:shrink-0"
        >
          {phone ? null : actions}
          <p id={saveHelpId} className="sr-only">
            {SAVE_REROLL_SR_HELP}
          </p>
          {!wide && <InspectorScopeTabs />}
          {saveError ? (
            <p role="alert" className="text-destructive text-sm">
              {saveError}
            </p>
          ) : null}
        </div>
      ) : null}
      {sheetTarget ? (
        <ExportSheet
          open={exportOpen}
          onOpenChange={(open) => {
            setExportOpen(open);
            if (!open) setExportCapture(null);
          }}
          target={sheetTarget}
        />
      ) : null}
      {wide && recipe && (
        <div className="flex min-h-0 flex-col border-r border-hairline text-sm">
          <InspectorScopeTabs recipe={recipe} />
          <div ref={setLayerPane} className="min-h-0 flex-1 overflow-y-auto p-2" />
        </div>
      )}
      <div className="lab-inspector-body min-h-0 overflow-y-auto flex min-w-0 flex-1 flex-col gap-4 p-3 pb-8">
        {editing && error ? (
          <p role="alert" className="whitespace-pre-wrap text-destructive text-sm">
            {error}
          </p>
        ) : null}
        {editing && recipe ? (
          <>
            <TabsContent value="layers" forceMount hidden={scope !== 'layers'}>
              <LayerList
                pane={layerPane}
                pieceActive={wide && scope === 'piece'}
                recipe={recipe}
                layerKeys={layerKeys}
                hidden={hidden}
                swatchHidden={swatchHidden}
                inspector={inspector}
                onSelectLayer={(key) => {
                  if (wide) onScopeChange('layers');
                  onSelectLayer(key);
                }}
                onSectionToggle={onSectionToggle}
                engineVersion={engineVersion}
                recipeName={typeof recipe.name === 'string' ? recipe.name : null}
                issues={issues}
                onLayerChange={onLayerChange}
                onSwatchHiddenChange={onSwatchHiddenChange}
                onToggleHidden={onToggleLayerHidden}
                onDuplicate={onDuplicateLayer}
                onCopyLayer={onCopyLayer}
                onPasteAt={onPasteAt}
                onMove={onMoveLayer}
                onDelete={onDeleteLayer}
                onAdd={() => {
                  if (wide) onScopeChange('layers');
                  onAddLayer();
                }}
              />
            </TabsContent>
            <TabsContent value="piece" forceMount hidden={scope !== 'piece'}>
              <div className="flex min-w-0 flex-col gap-4">
                <Field label="Name" path="name" issues={issues}>
                  {(id, invalid) => (
                    <Input
                      id={id}
                      autoComplete="off"
                      aria-invalid={invalid || undefined}
                      className="min-h-11 text-base"
                      {...nameProps}
                    />
                  )}
                </Field>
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
                <section className="flex min-w-0 flex-col gap-3" aria-label="Variation">
                  <SectionHeader title="Variation" />
                  <LabSeedControl seed={seed} pending={pending} onSeed={onSeed} onDice={onDice} />
                </section>
                <LabEnginePicker
                  engineVersion={engineVersion}
                  recipe={recipe}
                  issues={issues}
                  onEngine={onEngine}
                />
                <RecipeJsonPane recipe={recipe} issues={issues} onRecipe={onRecipe} />
              </div>
            </TabsContent>
          </>
        ) : null}
      </div>
      {editing && phone ? (
        <div
          data-lab-save-bar
          className="flex shrink-0 flex-col border-t border-hairline bg-surface-raised/95 px-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom,0px))] backdrop-blur-md"
        >
          {actions}
        </div>
      ) : null}
    </Tabs>
  );
}
