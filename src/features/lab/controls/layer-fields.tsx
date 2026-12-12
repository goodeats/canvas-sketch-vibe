import type { LabIssue } from '@shared/rolls/lab';
import type { ReactNode } from 'react';
import { Input } from '@/components/ui/input';
import type { LayerDraft } from '../lab-draft';
import { Field, NumberField, SelectField } from './field-helpers';
import { InspectorSection } from './inspector-section';
import { LayerFillFields } from './layer-fill-fields';
import { LayerFrameFields } from './layer-frame-fields';
import type { EditLayer } from './layer-group-props';
import { LayerImageFields } from './layer-image-fields';
import { LayerLayoutFields } from './layer-layout-fields';
import { LayerLineFields } from './layer-line-fields';
import { LayerPaletteFields } from './layer-palette-fields';
import { LayerRotateFields } from './layer-rotate-fields';
import { LayerSizeFields } from './layer-size-fields';
import { LayerStrokeFields } from './layer-stroke-fields';
import { LayerToneFields } from './layer-tone-fields';
import { PairedField } from './paired-field';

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
  | 'Tone';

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
  openSections,
  onSectionToggle,
  onChange
}: {
  layer: LayerDraft;
  index: number;
  engineVersion: string;
  recipeName: string | null;
  issues: LabIssue[];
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
  const group = { prefix, layer, issues, edit };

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
      {section('Layout', ['designs.layout'], <LayerLayoutFields {...group} />)}
      {section('Size', ['designs.size'], <LayerSizeFields {...group} />)}
      {section('Rotate', ['transform', 'designs.rotate'], <LayerRotateFields {...group} />)}
      {section('Fill', ['designs.fill'], <LayerFillFields {...group} />)}
      {section('Stroke', ['designs.stroke'], <LayerStrokeFields {...group} />)}
      {section('Line', ['designs.line'], <LayerLineFields {...group} />)}
      {section(
        'Palette',
        ['designs.palette'],
        <LayerPaletteFields {...group} index={index} recipeName={recipeName} />
      )}
      {section('Image', ['designs.image'], <LayerImageFields {...group} index={index} />)}
      {section('Tone', ['designs.tone'], <LayerToneFields {...group} engineVersion={engineVersion} />)}
    </div>
  );
}
