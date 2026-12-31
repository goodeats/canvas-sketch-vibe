import type { LabIssue } from '@shared/rolls/lab';
import { ChevronDown } from 'lucide-react';
import { type ReactNode, useId, useRef, useState } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NumberInput } from '@/components/ui/number-input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Slider } from '@/components/ui/slider';
import { BLEND_HELP_TEXT } from '@/lib/layer-copy';
import { cn } from '@/lib/utils';
import {
  type DesignStackKind,
  designStackMode,
  designStackRows,
  designStackSpec,
  engineSupportsDesignStack
} from '../lab-design-stacks';
import type { LayerDraft, RecipeDraft } from '../lab-draft';
import { authoredEdit, slots, target } from '../lab-shared';
import type { LayerSwatchHidden, SwatchField } from '../lab-swatches';
import { DesignSource } from './design-source';
import { controlClass, Field, SelectField } from './field-helpers';
import { InspectorSection } from './inspector-section';
import { LayerFillFields } from './layer-fill-fields';
import { LayerFrameFields } from './layer-frame-fields';
import type { EditLayer } from './layer-group-props';
import { LayerImageFields } from './layer-image-fields';
import { LayerLayoutFields } from './layer-layout-fields';
import { LayerLineFields } from './layer-line-fields';
import { LayerPaletteFields } from './layer-palette-fields';
import { LayerPlacementFields } from './layer-placement-fields';
import { LayerRotateDesignFields } from './layer-rotate-fields';
import { LayerSizeFields } from './layer-size-fields';
import { LayerStrokeFields } from './layer-stroke-fields';
import { LayerToneFields } from './layer-tone-fields';
import { PairedField } from './paired-field';
import { StackedDesignFields } from './stacked-design-fields';

export type LayerSection =
  | 'Layer'
  | 'Frame'
  | 'Layout'
  | 'Size'
  | 'Rotate'
  | 'Fill'
  | 'Stroke'
  | 'Line'
  | 'Palette'
  | 'Image'
  | 'Tone'
  | 'Placement';

export type LabInspectorState = {
  selectedKey: string | null;
  openSections: Partial<Record<LayerSection, boolean>>;
};

function opacitySliderValue(value: number | string): number {
  const numeric = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(numeric)) return 1;
  return Math.min(1, Math.max(0, numeric));
}

function opacityDisplay(value: number | string): string {
  if (typeof value === 'string' && value.trim() === '') return '1';
  return String(value);
}

/** Opacity trigger + popover with an autofocused 0–1 numeric input and slider. */
function OpacityField({
  path,
  value,
  issues,
  onChange
}: {
  path: string;
  value: number | string;
  issues: LabIssue[];
  onChange: (value: number | string) => void;
}) {
  const [open, setOpen] = useState(false);
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const sliderValue = opacitySliderValue(value);

  return (
    <Field label="Opacity" path={path} issues={issues}>
      {(id, invalid) => (
        <Popover
          open={open}
          onOpenChange={(next) => {
            setOpen(next);
            if (!next) inputRef.current?.blur();
          }}
        >
          <PopoverTrigger asChild>
            <button
              id={id}
              type="button"
              data-slot="opacity-trigger"
              aria-invalid={invalid || undefined}
              aria-haspopup="dialog"
              aria-expanded={open}
              className={cn(controlClass, 'flex items-center justify-between gap-2 text-left tabular-nums')}
            >
              <span className="min-w-0 truncate">{opacityDisplay(value)}</span>
              <ChevronDown className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            </button>
          </PopoverTrigger>
          <PopoverContent
            align="start"
            side="bottom"
            sideOffset={6}
            className="w-64 gap-3 p-3"
            aria-label="Opacity"
            onOpenAutoFocus={(event) => {
              event.preventDefault();
              inputRef.current?.focus();
              inputRef.current?.select();
            }}
          >
            <div className="flex flex-col gap-2.5">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor={inputId} className="text-xs text-muted-foreground">
                  Opacity value
                </Label>
                <span className="text-muted-foreground text-xs tabular-nums">0–1</span>
              </div>
              <NumberInput
                ref={inputRef}
                id={inputId}
                inputMode="decimal"
                autoComplete="off"
                aria-invalid={invalid || undefined}
                className="min-h-11 text-base tabular-nums"
                min={0}
                max={1}
                value={value}
                onValueChange={onChange}
              />
              <Slider
                aria-label="Opacity slider"
                min={0}
                max={1}
                step={0.01}
                value={sliderValue}
                className="w-full cursor-pointer accent-primary"
                onChange={(event) => {
                  const next = Number(event.target.value);
                  if (Number.isFinite(next)) onChange(Math.min(1, Math.max(0, next)));
                }}
              />
            </div>
          </PopoverContent>
        </Popover>
      )}
    </Field>
  );
}

export function LayerFields({
  recipe,
  views,
  layer,
  index,
  engineVersion,
  recipeName,
  issues,
  swatchHidden,
  onSwatchHiddenChange,
  openSections,
  onSectionToggle,
  onChange
}: {
  recipe?: RecipeDraft;
  views: LayerDraft[];
  layer: LayerDraft;
  index: number;
  engineVersion: string;
  recipeName: string | null;
  issues: LabIssue[];
  swatchHidden?: LayerSwatchHidden;
  onSwatchHiddenChange?: (field: SwatchField, hidden: boolean[]) => void;
  openSections: LabInspectorState['openSections'];
  onSectionToggle: (section: LayerSection, open: boolean) => void;
  onChange: (layer: LayerDraft) => void;
}) {
  const prefix = `layers.${index}`;
  const edit: EditLayer = (change) => {
    const next = structuredClone(layer);
    change(next);
    const authored =
      index < 0 ? { designs: (recipe?.designs ?? {}) as LayerDraft['designs'] } : recipe?.layers[index];
    onChange(authored ? authoredEdit(authored, layer, next) : next);
  };
  const group = { prefix, layer, issues, edit, swatchHidden, onSwatchHiddenChange };

  function section(title: LayerSection, source: string[] | DesignStackKind, children: ReactNode) {
    const paths =
      typeof source === 'string'
        ? [`designs.${designStackSpec(source).singularKey}`, `designs.${source}`]
        : source;
    if (title === 'Rotate') paths.push('transform');
    let count: string | undefined;
    if (typeof source === 'string' && engineSupportsDesignStack(source, engineVersion)) {
      const rows = designStackRows(layer, source);
      count =
        designStackMode(source) === 'paint'
          ? String(rows.length)
          : `${rows.some((row) => !row.hidden) ? 1 : 0} of ${rows.length} used`;
    }
    if (recipe && typeof source === 'string') {
      const key = designStackSpec(source).singularKey;
      const local = slots(recipe.layers[index]);
      const defaults = recipe.designs;
      const shared = defaults && (key in defaults || source in defaults);
      if (index < 0) count = shared ? 'Shared' : 'Not set';
      else if ((target(recipe, local[key]) ?? target(recipe, local[source])) !== undefined) count = 'Linked';
      else if (shared) count = key in local || source in local ? 'Custom' : 'Overall';
    }
    const issueCount = issues.filter((issue) =>
      paths.some((path) => {
        const fullPath = index < 0 ? path : `${prefix}.${path}`;
        return issue.path === fullPath || issue.path.startsWith(`${fullPath}.`);
      })
    ).length;
    return (
      <InspectorSection
        title={title}
        count={count}
        open={openSections[title] ?? (title === 'Layer' || title === 'Layout')}
        onOpenChange={(open) => onSectionToggle(title, open)}
        issueCount={issueCount}
        anchor={`${prefix}.sections.${title.toLowerCase()}`}
      >
        {title === 'Rotate' && index >= 0 && (
          <Field label="Layer rotate (°)" path={`${prefix}.transform.rotate`} issues={issues}>
            {(id, invalid) => (
              <NumberInput
                id={id}
                aria-invalid={invalid || undefined}
                className="min-h-11 text-base"
                value={typeof layer.transform?.rotate === 'number' ? layer.transform.rotate : 0}
                onValueChange={(value) =>
                  edit((next) => {
                    if (value === 0) delete next.transform;
                    else next.transform = { rotate: value };
                  })
                }
              />
            )}
          </Field>
        )}
        {recipe && typeof source === 'string' ? (
          <DesignSource recipe={recipe} views={views} index={index} kind={source} onChange={onChange}>
            {children}
          </DesignSource>
        ) : (
          children
        )}
      </InspectorSection>
    );
  }

  return (
    <div className="lab-inspector-fields flex min-w-0 flex-col">
      {index >= 0 && (
        <>
          <h3 className="px-3 pb-1 pt-4 font-medium text-muted-foreground text-xs">Layer</h3>
          {section(
            'Layer',
            ['name', 'opacity', 'blend'],
            <>
              <Field label="Layer name" path={`${prefix}.name`} issues={issues}>
                {(id, invalid) => (
                  <Input
                    id={id}
                    autoComplete="off"
                    aria-invalid={invalid || undefined}
                    className="min-h-11 text-base"
                    value={layer.name ?? ''}
                    onChange={(event) =>
                      edit((next) => {
                        if (event.target.value === '') delete next.name;
                        else next.name = event.target.value;
                      })
                    }
                  />
                )}
              </Field>
              <PairedField>
                <OpacityField
                  path={`${prefix}.opacity`}
                  value={layer.opacity ?? 1}
                  issues={issues}
                  onChange={(value) =>
                    edit((next) => {
                      if (value === '') delete next.opacity;
                      else next.opacity = value;
                    })
                  }
                />
                <SelectField
                  label="Blend"
                  path={`${prefix}.blend`}
                  value={layer.blend ?? ''}
                  issues={issues}
                  help={{ text: BLEND_HELP_TEXT, label: 'About blend' }}
                  options={[
                    { value: '', label: 'Default' },
                    { value: 'normal', label: 'Normal' },
                    { value: 'multiply', label: 'Multiply' },
                    { value: 'screen', label: 'Screen' }
                  ]}
                  onChange={(value) =>
                    edit((next) => {
                      if (value === '') delete next.blend;
                      else next.blend = value as LayerDraft['blend'];
                    })
                  }
                />
              </PairedField>
            </>
          )}
          <h3 className="px-3 pb-1 pt-4 font-medium text-muted-foreground text-xs">Shape</h3>
          {section('Frame', ['frame'], <LayerFrameFields {...group} />)}
        </>
      )}
      {section(
        'Layout',
        'layouts',
        <StackedDesignFields
          {...group}
          kind="layouts"
          engineVersion={engineVersion}
          renderSingular={(props) => <LayerLayoutFields {...props} />}
        />
      )}
      {section(
        'Size',
        'sizes',
        <StackedDesignFields
          {...group}
          kind="sizes"
          engineVersion={engineVersion}
          renderSingular={(props) => <LayerSizeFields {...props} />}
        />
      )}
      {section(
        'Rotate',
        'rotates',
        <StackedDesignFields
          {...group}
          kind="rotates"
          engineVersion={engineVersion}
          renderSingular={(props) => <LayerRotateDesignFields {...props} />}
        />
      )}
      <h3 className="px-3 pb-1 pt-4 font-medium text-muted-foreground text-xs">Color</h3>
      {section(
        'Palette',
        'palettes',
        <StackedDesignFields
          {...group}
          kind="palettes"
          engineVersion={engineVersion}
          renderSingular={(props) => <LayerPaletteFields {...props} index={index} recipeName={recipeName} />}
        />
      )}
      {section(
        'Fill',
        'fills',
        <StackedDesignFields
          {...group}
          kind="fills"
          engineVersion={engineVersion}
          renderSingular={(props) => <LayerFillFields {...props} engineVersion={engineVersion} />}
        />
      )}
      {section(
        'Stroke',
        'strokes',
        <StackedDesignFields
          {...group}
          kind="strokes"
          engineVersion={engineVersion}
          renderSingular={(props) => <LayerStrokeFields {...props} engineVersion={engineVersion} />}
        />
      )}
      {section(
        'Line',
        'lines',
        <StackedDesignFields
          {...group}
          kind="lines"
          engineVersion={engineVersion}
          renderSingular={(props) => <LayerLineFields {...props} />}
        />
      )}
      <h3 className="px-3 pb-1 pt-4 font-medium text-muted-foreground text-xs">Image &amp; effects</h3>
      {section(
        'Image',
        'images',
        <StackedDesignFields
          {...group}
          kind="images"
          engineVersion={engineVersion}
          renderSingular={(props) => <LayerImageFields {...props} index={index} />}
        />
      )}
      {section(
        'Tone',
        'tones',
        <StackedDesignFields
          {...group}
          kind="tones"
          engineVersion={engineVersion}
          renderSingular={(props) => <LayerToneFields {...props} engineVersion={engineVersion} />}
        />
      )}
      {section(
        'Placement',
        'placements',
        <StackedDesignFields
          {...group}
          kind="placements"
          engineVersion={engineVersion}
          renderSingular={(props) => <LayerPlacementFields {...props} />}
        />
      )}
    </div>
  );
}
