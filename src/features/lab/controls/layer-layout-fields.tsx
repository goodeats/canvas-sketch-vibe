import { setLayoutStyle } from '../lab-draft';
import { NumberField, SelectField } from './field-helpers';
import type { LayerGroupProps } from './layer-group-props';
import { PairedField } from './paired-field';

export function LayerLayoutFields({ prefix, layer, issues, edit }: LayerGroupProps) {
  const layout = layer.designs.layout;
  return (
    <>
      <SelectField
        label="Layout"
        path={`${prefix}.designs.layout.style`}
        value={layout.style}
        issues={issues}
        options={[
          { value: 'random', label: 'random' },
          { value: 'grid', label: 'grid' },
          { value: 'tessellate', label: 'tessellate' }
        ]}
        onChange={(value) => edit((next) => setLayoutStyle(next, value as 'random' | 'grid' | 'tessellate'))}
      />
      {layout.style === 'random' ? (
        <NumberField
          label="Count"
          path={`${prefix}.designs.layout.count`}
          value={layout.count}
          issues={issues}
          onChange={(value) =>
            edit((next) => {
              if (next.designs.layout.style === 'random') next.designs.layout.count = value;
            })
          }
        />
      ) : null}
      {layout.style === 'grid' ? (
        <PairedField>
          <NumberField
            label="Rows"
            path={`${prefix}.designs.layout.rows`}
            value={layout.rows}
            issues={issues}
            onChange={(value) =>
              edit((next) => {
                if (next.designs.layout.style === 'grid') next.designs.layout.rows = value;
              })
            }
          />
          <NumberField
            label="Columns"
            path={`${prefix}.designs.layout.columns`}
            value={layout.columns}
            issues={issues}
            onChange={(value) =>
              edit((next) => {
                if (next.designs.layout.style === 'grid') next.designs.layout.columns = value;
              })
            }
          />
        </PairedField>
      ) : null}
      {layout.style === 'tessellate' ? (
        <PairedField>
          <NumberField
            label="Columns"
            path={`${prefix}.designs.layout.columns`}
            value={layout.columns}
            issues={issues}
            onChange={(value) =>
              edit((next) => {
                if (next.designs.layout.style === 'tessellate') next.designs.layout.columns = value;
              })
            }
          />
          <NumberField
            label="Angle (°)"
            path={`${prefix}.designs.layout.angle`}
            value={typeof layout.angle === 'number' ? layout.angle : 0}
            issues={issues}
            onChange={(value) =>
              edit((next) => {
                if (next.designs.layout.style !== 'tessellate') return;
                if (value === 0) {
                  delete next.designs.layout.angle;
                } else {
                  next.designs.layout.angle = value;
                }
              })
            }
          />
        </PairedField>
      ) : null}
    </>
  );
}
