import { PaintRangeLayout } from '@/components/sidebar/fields/paint-color-fields';
import { basisOptions, ColorField, FILL_BASES, PaletteHint, SelectField, Swatches } from './field-helpers';
import { changePaintBasis } from './paint-skip';
import { type PaintFieldsProps, PaintSkipFields } from './paint-skip-fields';

export function LayerFillFields(props: PaintFieldsProps) {
  const { prefix, layer, issues, edit, swatchHidden, onSwatchHiddenChange } = props;
  const fill = layer.designs.fill;
  const image = layer.designs.image;
  const fillBases = image ? FILL_BASES : FILL_BASES.filter((basis) => basis !== 'pixel');

  return (
    <>
      <SelectField
        label="Fill"
        path={`${prefix}.designs.fill.basis`}
        value={fill.basis}
        issues={issues}
        options={basisOptions(fillBases, fill.basis)}
        onChange={(value) => {
          edit((next) => {
            changePaintBasis(next, 'fill', value, props.engineVersion);
          });
          onSwatchHiddenChange?.('fill', []);
        }}
      />
      {fill.basis?.startsWith('palette-') && <PaletteHint prefix={prefix} />}
      <PaintSkipFields {...props} kind="fill" />
      {fill.basis === 'defined' ? (
        <ColorField
          label="Fill color"
          path={`${prefix}.designs.fill.color`}
          value={fill.color ?? ''}
          issues={issues}
          onChange={(value) =>
            edit((next) => {
              next.designs.fill = { basis: 'defined', color: value };
            })
          }
        />
      ) : null}
      {fill.basis === 'range' ? (
        <PaintRangeLayout>
          <ColorField
            label="Fill from"
            path={`${prefix}.designs.fill.from`}
            value={fill.from ?? ''}
            issues={issues}
            onChange={(value) =>
              edit((next) => {
                next.designs.fill = { basis: 'range', from: value, to: next.designs.fill.to ?? '#ffffff' };
              })
            }
          />
          <ColorField
            label="Fill to"
            path={`${prefix}.designs.fill.to`}
            value={fill.to ?? ''}
            issues={issues}
            onChange={(value) =>
              edit((next) => {
                next.designs.fill = { basis: 'range', from: next.designs.fill.from ?? '#000000', to: value };
              })
            }
          />
        </PaintRangeLayout>
      ) : null}
      {fill.basis === 'match-stroke' ? (
        <Swatches
          label="Fill colors"
          addLabel="Add fill color"
          path={`${prefix}.designs.fill.colors`}
          colors={fill.colors ?? ['#000000']}
          issues={issues}
          hidden={swatchHidden?.fill ?? []}
          onChange={(colors) =>
            edit((next) => {
              next.designs.fill = { basis: 'match-stroke', colors };
            })
          }
          onHiddenChange={(hidden) => onSwatchHiddenChange?.('fill', hidden)}
        />
      ) : null}
    </>
  );
}
