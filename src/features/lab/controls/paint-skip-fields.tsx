import { Label } from '@/components/ui/label';
import { NumberField } from './field-helpers';
import type { LayerGroupProps } from './layer-group-props';
import { canIncludeSkip, type Paint, setSkip, supportsSkip } from './paint-skip';

export type PaintFieldsProps = LayerGroupProps & { engineVersion?: string };

export function PaintSkipFields({
  kind,
  layer,
  engineVersion,
  edit,
  prefix,
  issues
}: PaintFieldsProps & { kind: 'fill' | 'stroke' }) {
  const paint: Paint | undefined = layer.designs[kind];
  if (!paint || !supportsSkip(paint.basis)) return null;
  if (!canIncludeSkip(engineVersion))
    return (
      <p className="text-xs text-muted-foreground">Include skip (none) requires engine 2.18.0 or later.</p>
    );

  return (
    <>
      <Label className="flex min-h-11 cursor-pointer items-center gap-2">
        <input
          type="checkbox"
          className="size-4 accent-primary"
          checked={paint.skip ?? false}
          onChange={(event) => {
            const enabled = event.currentTarget.checked;
            edit((next) => {
              const target = next.designs[kind];
              if (target) setSkip(target, enabled);
            });
          }}
        />
        Include skip (none)
      </Label>
      {paint.skip && paint.basis === 'palette-random' && (
        <NumberField
          label="Skip weight"
          path={`${prefix}.designs.${kind}.skipWeight`}
          issues={issues}
          value={paint.skipWeight ?? 1}
          onChange={(value) =>
            edit((next) => {
              const target: Paint | undefined = next.designs[kind];
              if (target) target.skipWeight = value;
            })
          }
        />
      )}
    </>
  );
}
