import { setLineMode } from '../lab-draft';
import { NumberField, SelectField } from './field-helpers';
import type { LayerGroupProps } from './layer-group-props';
import { PairedField } from './paired-field';

export function LayerLineFields({ prefix, layer, issues, edit }: LayerGroupProps) {
  const line = layer.designs.line;
  const width = line?.width ?? 1;
  const ranged = typeof width === 'object';

  return (
    <>
      <SelectField
        label="Line width"
        path={`${prefix}.designs.line.width`}
        value={ranged ? 'range' : 'fixed'}
        issues={issues}
        options={[
          { value: 'fixed', label: 'Fixed' },
          { value: 'range', label: 'Range' }
        ]}
        onChange={(value) => edit((next) => setLineMode(next, value as 'fixed' | 'range'))}
      />
      {ranged && typeof width === 'object' ? (
        <PairedField>
          <NumberField
            label="Line min"
            path={`${prefix}.designs.line.width.min`}
            value={width.min}
            issues={issues}
            onChange={(value) =>
              edit((next) => {
                const current = next.designs.line?.width;
                const max = typeof current === 'object' ? current.max : value;
                next.designs.line = {
                  width: { min: value, max },
                  format: next.designs.line?.format ?? 'pixel',
                  basis: next.designs.line?.basis ?? 'size'
                };
              })
            }
          />
          <NumberField
            label="Line max"
            path={`${prefix}.designs.line.width.max`}
            value={width.max}
            issues={issues}
            onChange={(value) =>
              edit((next) => {
                const current = next.designs.line?.width;
                const min = typeof current === 'object' ? current.min : value;
                next.designs.line = {
                  width: { min, max: value },
                  format: next.designs.line?.format ?? 'pixel',
                  basis: next.designs.line?.basis ?? 'size'
                };
              })
            }
          />
        </PairedField>
      ) : (
        <div data-lab-path={`${prefix}.designs.line.width.value`}>
          <NumberField
            label="Width"
            path={`${prefix}.designs.line.width`}
            value={width as number | string}
            issues={issues}
            onChange={(value) =>
              edit((next) => {
                next.designs.line = {
                  width: value,
                  format: next.designs.line?.format ?? 'pixel',
                  basis: next.designs.line?.basis ?? 'size'
                };
              })
            }
          />
        </div>
      )}
      <SelectField
        label="Line format"
        path={`${prefix}.designs.line.format`}
        value={line?.format ?? 'pixel'}
        issues={issues}
        options={[
          { value: 'pixel', label: 'pixel' },
          { value: 'percent', label: 'percent' }
        ]}
        onChange={(value) =>
          edit((next) => {
            const current = next.designs.line?.width ?? 1;
            next.designs.line = {
              width: current,
              format: value as 'percent' | 'pixel',
              basis: next.designs.line?.basis ?? 'size'
            };
          })
        }
      />
      <SelectField
        label="Line basis"
        path={`${prefix}.designs.line.basis`}
        value={line?.basis ?? 'size'}
        issues={issues}
        options={[
          { value: 'size', label: 'size' },
          { value: 'canvas-width', label: 'canvas-width' },
          { value: 'canvas-height', label: 'canvas-height' }
        ]}
        onChange={(value) =>
          edit((next) => {
            const current = next.designs.line?.width ?? 1;
            next.designs.line = {
              width: current,
              format: next.designs.line?.format ?? 'pixel',
              basis: value as 'size' | 'canvas-width' | 'canvas-height'
            };
          })
        }
      />
    </>
  );
}
