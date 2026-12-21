import type { LabIssue } from '@shared/rolls/lab';
import type { ReactNode } from 'react';
import { Input } from '@/components/ui/input';
import type { LayerDraft } from '../lab-draft';
import type { LayerSwatchHidden, SwatchField } from '../lab-swatches';
import { Field, NumberField, SelectField } from './field-helpers';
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

export function LayerFields({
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
    onChange(next);
  };
  const group = { prefix, layer, issues, edit, swatchHidden, onSwatchHiddenChange };

  function section(title: LayerSection, paths: string[], children: ReactNode) {
    const issueCount = issues.filter((issue) =>
      paths.some((path) => {
        const fullPath = `${prefix}.${path}`;
        return issue.path === fullPath || issue.path.startsWith(`${fullPath}.`);
      })
    ).length;
    return (
      <InspectorSection
        title={title}
        open={openSections[title] ?? (title === 'Layer' || title === 'Layout')}
        onOpenChange={(open) => onSectionToggle(title, open)}
        issueCount={issueCount}
        anchor={`${prefix}.sections.${title.toLowerCase()}`}
      >
        {children}
      </InspectorSection>
    );
  }

  return (
    <div className="lab-inspector-fields flex min-w-0 flex-col">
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
            <NumberField
              label="Opacity"
              path={`${prefix}.opacity`}
              value={layer.opacity ?? ''}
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
              options={[
                { value: '', label: 'Default' },
                { value: 'normal', label: 'normal' },
                { value: 'multiply', label: 'multiply' },
                { value: 'screen', label: 'screen' }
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
      {section('Frame', ['frame'], <LayerFrameFields {...group} />)}
      {section(
        'Layout',
        ['designs.layout', 'designs.layouts'],
        <StackedDesignFields
          {...group}
          kind="layouts"
          engineVersion={engineVersion}
          renderSingular={(props) => <LayerLayoutFields {...props} />}
        />
      )}
      {section(
        'Size',
        ['designs.size', 'designs.sizes'],
        <StackedDesignFields
          {...group}
          kind="sizes"
          engineVersion={engineVersion}
          renderSingular={(props) => <LayerSizeFields {...props} />}
        />
      )}
      {section(
        'Rotate',
        ['transform', 'designs.rotate', 'designs.rotates'],
        <>
          <NumberField
            label="Layer rotate (°)"
            path={`${prefix}.transform.rotate`}
            value={typeof layer.transform?.rotate === 'number' ? layer.transform.rotate : 0}
            issues={issues}
            onChange={(value) =>
              edit((next) => {
                if (value === 0) delete next.transform;
                else next.transform = { rotate: value };
              })
            }
          />
          <StackedDesignFields
            {...group}
            kind="rotates"
            engineVersion={engineVersion}
            renderSingular={(props) => <LayerRotateDesignFields {...props} />}
          />
        </>
      )}
      {section(
        'Fill',
        ['designs.fill', 'designs.fills'],
        <StackedDesignFields
          {...group}
          kind="fills"
          engineVersion={engineVersion}
          renderSingular={(props) => <LayerFillFields {...props} />}
        />
      )}
      {section(
        'Stroke',
        ['designs.stroke', 'designs.strokes'],
        <StackedDesignFields
          {...group}
          kind="strokes"
          engineVersion={engineVersion}
          renderSingular={(props) => <LayerStrokeFields {...props} />}
        />
      )}
      {section(
        'Line',
        ['designs.line', 'designs.lines'],
        <StackedDesignFields
          {...group}
          kind="lines"
          engineVersion={engineVersion}
          renderSingular={(props) => <LayerLineFields {...props} />}
        />
      )}
      {section(
        'Palette',
        ['designs.palette', 'designs.palettes'],
        <StackedDesignFields
          {...group}
          kind="palettes"
          engineVersion={engineVersion}
          renderSingular={(props) => <LayerPaletteFields {...props} index={index} recipeName={recipeName} />}
        />
      )}
      {section(
        'Image',
        ['designs.image', 'designs.images'],
        <StackedDesignFields
          {...group}
          kind="images"
          engineVersion={engineVersion}
          renderSingular={(props) => <LayerImageFields {...props} index={index} />}
        />
      )}
      {section(
        'Tone',
        ['designs.tone', 'designs.tones'],
        <StackedDesignFields
          {...group}
          kind="tones"
          engineVersion={engineVersion}
          renderSingular={(props) => <LayerToneFields {...props} engineVersion={engineVersion} />}
        />
      )}
      {section(
        'Placement',
        ['designs.placement', 'designs.placements'],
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
