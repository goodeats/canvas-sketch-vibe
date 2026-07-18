import type { ReactNode } from 'react';
import { sketchColorToCss, visiblePaletteColors, type PaletteColor } from '@shared/sketch';
import {
  PaletteColorList,
  PaletteHeaderAddButton,
  paletteAddColorAction
} from '../fields/palette-color-list';
import { SidebarPanel } from '../shell/sidebar-panel';

export interface PaletteDesignPanelProps {
  palette: PaletteColor[];
  onPaletteChange: (palette: PaletteColor[]) => void;
  inheritToggle?: ReactNode;
}

export function PaletteDesignPanel({ palette, onPaletteChange, inheritToggle }: PaletteDesignPanelProps) {
  const visible = visiblePaletteColors(palette);

  return (
    <SidebarPanel
      title="Palette"
      bodyLayout="stack"
      inheritToggle={inheritToggle}
      headerActions={(
        <PaletteHeaderAddButton onClick={paletteAddColorAction(onPaletteChange, palette)} />
      )}
    >
      <div className="flex w-full flex-col gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {visible.map((entry) => (
            <span
              key={entry.id}
              aria-hidden
              className="size-4 rounded-full ring-1 ring-white/15"
              style={{ backgroundColor: sketchColorToCss(entry.color) }}
            />
          ))}
          <span className="text-xs text-muted-foreground tabular-nums">
            {visible.length} of {palette.length}
          </span>
        </div>

        <PaletteColorList palette={palette} onPaletteChange={onPaletteChange} />
      </div>
    </SidebarPanel>
  );
}
