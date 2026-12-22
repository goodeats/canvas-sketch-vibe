import { messagesFor, NumberField, SelectField } from './field-helpers';
import type { LayerGroupProps } from './layer-group-props';
import { PairedField } from './paired-field';

function setRotateBasis(
  layer: LayerGroupProps['layer'],
  basis: 'defined' | 'random' | 'values-random' | 'values-loop' | 'values-loop-reverse'
) {
  if (basis === 'defined') layer.designs.rotate = { basis: 'defined', value: 0 };
  else if (basis === 'random') layer.designs.rotate = { basis: 'random', min: 0, max: 360 };
  else layer.designs.rotate = { basis, values: [0, 90, 180, 270] };
}

/** Per-triangle rotate (`designs.rotate` / `rotates[]`). Layer transform stays separate. */
export function LayerRotateDesignFields({ prefix, layer, issues, edit }: LayerGroupProps) {
  const rotate = layer.designs.rotate ?? { basis: 'defined', value: 0 };
  const basis = rotate.basis ?? 'defined';

  return (
    <>
      <SelectField
        label="Rotate"
        path={`${prefix}.designs.rotate.basis`}
        value={basis}
        issues={issues}
        options={[
          { value: 'defined', label: 'defined' },
          { value: 'random', label: 'random' },
          { value: 'values-random', label: 'values-random' },
          { value: 'values-loop', label: 'values-loop' },
          { value: 'values-loop-reverse', label: 'values-loop-reverse' }
        ]}
        onChange={(value) =>
          edit((next) =>
            setRotateBasis(
              next,
              value as 'defined' | 'random' | 'values-random' | 'values-loop' | 'values-loop-reverse'
            )
          )
        }
      />
      {basis === 'defined' ? (
        <NumberField
          label="Angle (°)"
          path={`${prefix}.designs.rotate.value`}
          value={typeof rotate.value === 'number' || typeof rotate.value === 'string' ? rotate.value : 0}
          issues={issues}
          onChange={(value) =>
            edit((next) => {
              next.designs.rotate = { basis: 'defined', value };
            })
          }
        />
      ) : null}
      {basis === 'random' ? (
        <PairedField>
          <NumberField
            label="Min (°)"
            path={`${prefix}.designs.rotate.min`}
            value={'min' in rotate ? (rotate.min as number | string) : 0}
            issues={issues}
            onChange={(value) =>
              edit((next) => {
                const current = next.designs.rotate;
                const max = current && 'max' in current ? (current.max as number | string) : 360;
                next.designs.rotate = { basis: 'random', min: value, max };
              })
            }
          />
          <NumberField
            label="Max (°)"
            path={`${prefix}.designs.rotate.max`}
            value={'max' in rotate ? (rotate.max as number | string) : 360}
            issues={issues}
            onChange={(value) =>
              edit((next) => {
                const current = next.designs.rotate;
                const min = current && 'min' in current ? (current.min as number | string) : 0;
                next.designs.rotate = { basis: 'random', min, max: value };
              })
            }
          />
        </PairedField>
      ) : null}
      {messagesFor(issues, `${prefix}.designs.rotate`).map((message) => (
        <p key={message} role="alert" className="text-destructive text-sm">
          {message}
        </p>
      ))}
    </>
  );
}

export function LayerRotateFields({ prefix, layer, issues, edit }: LayerGroupProps) {
  return (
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
      <LayerRotateDesignFields prefix={prefix} layer={layer} issues={issues} edit={edit} />
    </>
  );
}
