import type { LabIssue } from '@shared/rolls/lab';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { LayerDraft } from '../lab-draft';
import { Field, NumberField, SelectField } from './field-helpers';
import { LayerFillFields } from './layer-fill-fields';
import { LayerFrameFields } from './layer-frame-fields';
import type { EditLayer } from './layer-group-props';
import { LayerImageFields } from './layer-image-fields';
import { LayerLayoutFields } from './layer-layout-fields';
import { LayerLineFields } from './layer-line-fields';
import { LayerPaletteFields } from './layer-palette-fields';
import { LayerRotateMessages } from './layer-rotate-messages';
import { LayerSizeFields } from './layer-size-fields';
import { LayerStrokeFields } from './layer-stroke-fields';
import { LayerToneFields } from './layer-tone-fields';

export function LayerFields({
  layer,
  index,
  count,
  engineVersion,
  recipeName,
  issues,
  onChange,
  onRemove
}: {
  layer: LayerDraft;
  index: number;
  count: number;
  engineVersion: string;
  recipeName: string | null;
  issues: LabIssue[];
  onChange: (layer: LayerDraft) => void;
  onRemove: () => void;
}) {
  const prefix = `layers.${index}`;
  const edit: EditLayer = (change) => {
    const next = structuredClone(layer);
    change(next);
    onChange(next);
  };
  const group = { prefix, layer, issues, edit };

  return (
    <section className="flex min-w-0 flex-col gap-3 border-t pt-4" aria-label={`Layer ${index + 1}`}>
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-medium text-sm">Layer {index + 1}</h3>
        <Button type="button" variant="outline" className="min-h-11" disabled={count <= 1} onClick={onRemove}>
          Remove layer
        </Button>
      </div>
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
      <LayerFrameFields {...group} />
      <LayerLayoutFields {...group} />
      <LayerRotateMessages prefix={prefix} issues={issues} />
      <LayerSizeFields {...group} />
      <LayerPaletteFields {...group} index={index} recipeName={recipeName} />
      <LayerImageFields {...group} index={index} />
      <LayerToneFields {...group} engineVersion={engineVersion} />
      <LayerFillFields {...group} />
      <LayerStrokeFields {...group} />
      <LayerLineFields {...group} />
    </section>
  );
}
