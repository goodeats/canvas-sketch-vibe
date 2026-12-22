import { setFillBasis } from '../lab-draft';
import { basisOptions, ColorField, FILL_BASES, PaletteHint, SelectField, Swatches } from './field-helpers';
import type { LayerGroupProps } from './layer-group-props';

export function LayerFillFields({
  prefix,
  layer,
  issues,
  edit,
  swatchHidden,
  onSwatchHiddenChange
}: LayerGroupProps) {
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
          edit((next) => setFillBasis(next, value));
          onSwatchHiddenChange?.('fill', []);
        }}
      />
      {fill.basis?.startsWith('palette-') && <PaletteHint prefix={prefix} />}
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
        <div className="grid min-w-0 gap-2">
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
        </div>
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
