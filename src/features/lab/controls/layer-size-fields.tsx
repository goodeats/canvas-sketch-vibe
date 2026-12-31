import { NumberInput } from '@/components/ui/number-input';
import { Field, SelectField } from './field-helpers';
import type { LayerGroupProps } from './layer-group-props';
import { PairedField } from './paired-field';

export function LayerSizeFields({ prefix, layer, issues, edit }: LayerGroupProps) {
  return (
    <>
      <PairedField>
        <Field label="Size min" path={`${prefix}.designs.size.min`} issues={issues}>
          {(id, invalid) => (
            <NumberInput
              id={id}
              aria-invalid={invalid || undefined}
              className="min-h-11 text-base"
              value={layer.designs.size.min}
              onValueChange={(value) =>
                edit((next) => {
                  next.designs.size.min = value;
                })
              }
            />
          )}
        </Field>
        <Field label="Size max" path={`${prefix}.designs.size.max`} issues={issues}>
          {(id, invalid) => (
            <NumberInput
              id={id}
              aria-invalid={invalid || undefined}
              className="min-h-11 text-base"
              value={layer.designs.size.max}
              onValueChange={(value) =>
                edit((next) => {
                  next.designs.size.max = value;
                })
              }
            />
          )}
        </Field>
      </PairedField>
      <SelectField
        label="Size format"
        path={`${prefix}.designs.size.format`}
        value={layer.designs.size.format ?? 'percent'}
        issues={issues}
        options={[
          { value: 'percent', label: 'percent' },
          { value: 'pixel', label: 'pixel' }
        ]}
        onChange={(value) =>
          edit((next) => {
            next.designs.size.format = value as 'percent' | 'pixel';
          })
        }
      />
      <SelectField
        label="Size basis"
        path={`${prefix}.designs.size.basis`}
        value={layer.designs.size.basis ?? 'canvas-width'}
        issues={issues}
        options={[
          { value: 'canvas-width', label: 'canvas-width' },
          { value: 'canvas-height', label: 'canvas-height' }
        ]}
        onChange={(value) =>
          edit((next) => {
            next.designs.size.basis = value as 'canvas-width' | 'canvas-height';
          })
        }
      />
    </>
  );
}
