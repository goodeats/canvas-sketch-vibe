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
  edit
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
        onChange={(colors) =>
          edit((next) => {
            next.designs.palette = colors;
          })
        }
      />
      <SavedPaletteActions
        colors={layer.designs.palette}
        layerIndex={index}
        recipeName={recipeName}
        source={paletteSource}
        onColors={(colors) =>
          edit((next) => {
            next.designs.palette = colors;
          })
        }
        onSource={setPaletteSource}
      />
    </>
  );
}
