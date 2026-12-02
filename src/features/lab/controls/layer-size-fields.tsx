import { NumberField, SelectField } from './field-helpers';
import type { LayerGroupProps } from './layer-group-props';

export function LayerSizeFields({ prefix, layer, issues, edit }: LayerGroupProps) {
  return (
    <>
      <div className="grid min-w-0 grid-cols-2 gap-2">
        <NumberField
          label="Size min"
          path={`${prefix}.designs.size.min`}
          value={layer.designs.size.min}
          issues={issues}
          onChange={(value) =>
            edit((next) => {
              next.designs.size.min = value;
            })
          }
        />
        <NumberField
          label="Size max"
          path={`${prefix}.designs.size.max`}
          value={layer.designs.size.max}
          issues={issues}
          onChange={(value) =>
            edit((next) => {
              next.designs.size.max = value;
            })
          }
        />
      </div>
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
