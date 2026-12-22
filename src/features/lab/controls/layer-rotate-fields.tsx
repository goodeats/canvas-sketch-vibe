import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { designLabel } from './design-labels';
import { Field, messagesFor, NumberField, SelectField, useRowKeys } from './field-helpers';
import type { LayerGroupProps } from './layer-group-props';
import { PairedField } from './paired-field';

function setRotateBasis(
  layer: LayerGroupProps['layer'],
  basis: 'defined' | 'random' | 'values-random' | 'values-loop' | 'values-loop-reverse'
) {
  if (basis === 'defined') layer.designs.rotate = { basis: 'defined', value: 0 };
  else if (basis === 'random') layer.designs.rotate = { basis: 'random', min: 0, max: 360 };
  else layer.designs.rotate = { basis, values: layer.designs.rotate?.values ?? [0, 90, 180, 270] };
}

/** Per-triangle rotate (`designs.rotate` / `rotates[]`). Layer transform stays separate. */
export function LayerRotateDesignFields({ prefix, layer, issues, edit }: LayerGroupProps) {
  const rotate = layer.designs.rotate ?? { basis: 'defined', value: 0 };
  const basis = rotate.basis ?? 'defined';

  const values = rotate.values ?? [];
  const keys = useRowKeys(values.length);
  function update(values: (number | string)[]) {
    edit((next) => {
      if (next.designs.rotate) next.designs.rotate.values = values;
    });
  }
  return (
    <>
      <SelectField
        label="Rotate"
        path={`${prefix}.designs.rotate.basis`}
        value={basis}
        issues={issues}
        options={['defined', 'random', 'values-random', 'values-loop', 'values-loop-reverse'].map(
          (value) => ({ value, label: designLabel(value, true) })
        )}
        onChange={(value) =>
          edit((next) =>
            setRotateBasis(
              next,
              value as 'defined' | 'random' | 'values-random' | 'values-loop' | 'values-loop-reverse'
            )
          )
        }
      />

      {basis.startsWith('values-') && (
        <Field label="Angles" path={prefix + '.designs.rotate.values'} issues={issues} includeChildren>
          {(id, invalid) => (
            <div className="grid gap-2">
              <p className="text-muted-foreground text-xs">Enter degrees or compass directions (NE, SW).</p>
              {values.map((value, index) => (
                <div key={keys[index]} className="flex gap-2">
                  <Input
                    id={index === 0 ? id : undefined}
                    aria-label={'Angle ' + (index + 1)}
                    aria-invalid={invalid || undefined}
                    className="min-h-11 text-base"
                    value={value}
                    onChange={(event) => {
                      const raw = event.target.value;
                      const next = values.slice();
                      next[index] =
                        raw.trim() && Number.isFinite(Number(raw)) && !raw.endsWith('.')
                          ? Number(raw)
                          : raw.toUpperCase();
                      update(next);
                    }}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    className="min-h-11"
                    disabled={values.length <= 1}
                    aria-label={'Remove angle ' + (index + 1)}
                    onClick={() => update(values.filter((_, i) => i !== index))}
                  >
                    Remove
                  </Button>
                </div>
              ))}
              <Button
                type="button"
                variant="outline"
                className="min-h-11"
                onClick={() => update([...values, 0])}
              >
                Add angle
              </Button>
            </div>
          )}
        </Field>
      )}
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
