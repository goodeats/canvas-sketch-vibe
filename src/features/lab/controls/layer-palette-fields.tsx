import { useState } from 'react';
import { SavedPaletteActions } from '../saved-palette-actions';
import type { LayerPaletteSource } from '../saved-palettes-client';
import { Swatches } from './field-helpers';
import type { LayerGroupProps } from './layer-group-props';

export function LayerPaletteFields({
  prefix,
  layer,
  index,
  recipeName,
  issues,
  edit,
  swatchHidden,
  onSwatchHiddenChange
}: LayerGroupProps & { index: number; recipeName: string | null }) {
  const [paletteSource, setPaletteSource] = useState<LayerPaletteSource | null>(null);
  return (
    <>
      <Swatches
        label="Palette"
        addLabel="Add palette swatch"
        path={`${prefix}.designs.palette`}
        colors={layer.designs.palette}
        issues={issues}
        hidden={swatchHidden?.palette ?? []}
        onChange={(colors) =>
          edit((next) => {
            next.designs.palette = colors;
          })
        }
        onHiddenChange={(hidden) => onSwatchHiddenChange?.('palette', hidden)}
      />
      <SavedPaletteActions
        colors={layer.designs.palette}
        layerIndex={index}
        recipeName={recipeName}
        source={paletteSource}
        onColors={(colors) => {
          edit((next) => {
            next.designs.palette = colors;
          });
          onSwatchHiddenChange?.('palette', []);
        }}
        onSource={setPaletteSource}
      />
    </>
  );
}
