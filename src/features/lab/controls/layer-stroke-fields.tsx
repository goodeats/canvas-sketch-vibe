import { PaintRangeLayout } from '@/components/sidebar/fields/paint-color-fields';
import { basisOptions, ColorField, PaletteHint, SelectField, STROKE_BASES } from './field-helpers';
import { changePaintBasis } from './paint-skip';
import { type PaintFieldsProps, PaintSkipFields } from './paint-skip-fields';

export function LayerStrokeFields(props: PaintFieldsProps) {
  const { prefix, layer, issues, edit } = props;
  const strokeBasis = layer.designs.stroke?.basis ?? 'none';
  const image = layer.designs.image;
  const strokeBases = image ? STROKE_BASES : STROKE_BASES.filter((basis) => basis !== 'pixel');

  return (
    <>
      <SelectField
        label="Stroke"
        path={`${prefix}.designs.stroke.basis`}
        value={strokeBasis}
        issues={issues}
        options={basisOptions(strokeBases, strokeBasis)}
        onChange={(value) =>
          edit((next) => {
            changePaintBasis(next, 'stroke', value, props.engineVersion);
          })
        }
      />
      {strokeBasis?.startsWith('palette-') && <PaletteHint prefix={prefix} />}
      <PaintSkipFields {...props} kind="stroke" />
      {strokeBasis === 'defined' ? (
        <ColorField
          label="Stroke color"
          path={`${prefix}.designs.stroke.color`}
          value={layer.designs.stroke?.color ?? ''}
          issues={issues}
          onChange={(value) =>
            edit((next) => {
              next.designs.stroke = { basis: 'defined', color: value };
            })
          }
        />
      ) : null}
      {strokeBasis === 'range' ? (
        <PaintRangeLayout>
          <ColorField
            label="Stroke from"
            path={`${prefix}.designs.stroke.from`}
            value={layer.designs.stroke?.from ?? ''}
            issues={issues}
            onChange={(value) =>
              edit((next) => {
                next.designs.stroke = {
                  basis: 'range',
                  from: value,
                  to: next.designs.stroke?.to ?? '#ffffff'
                };
              })
            }
          />
          <ColorField
            label="Stroke to"
            path={`${prefix}.designs.stroke.to`}
            value={layer.designs.stroke?.to ?? ''}
            issues={issues}
            onChange={(value) =>
              edit((next) => {
                next.designs.stroke = {
                  basis: 'range',
                  from: next.designs.stroke?.from ?? '#000000',
                  to: value
                };
              })
            }
          />
        </PaintRangeLayout>
      ) : null}
    </>
  );
}
