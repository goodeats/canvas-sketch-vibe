import type { ReactNode } from 'react';
import { PlusIcon } from 'lucide-react';
import { sketchColorToCss } from '@shared/sketch';
import { Button } from '@/components/ui/button';
import { PaletteColorRow } from '../fields/PaletteColorRow';
import { SidebarPanel } from '../shell/SidebarPanel';

export interface PaletteDesignPanelProps {
  palette: string[];
  onPaletteChange: (palette: string[]) => void;
  inheritToggle?: ReactNode;
}

export function PaletteDesignPanel({ palette, onPaletteChange, inheritToggle }: PaletteDesignPanelProps) {
  return (
    <SidebarPanel title="Palette" bodyLayout="stack" inheritToggle={inheritToggle}>
      <div className="flex w-full flex-col gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {palette.map((color, index) => (
            <span
              key={`${index}-${color}`}
              aria-hidden
              className="size-4 rounded-full ring-1 ring-white/15"
              style={{ backgroundColor: sketchColorToCss(color) }}
            />
          ))}
          <span className="text-xs text-muted-foreground tabular-nums">
            {palette.length} {palette.length === 1 ? 'color' : 'colors'}
          </span>
        </div>

        <div className="space-y-2">
          {palette.map((color, index) => (
            <PaletteColorRow
              key={`${index}-${color}`}
              color={color}
              index={index}
              canRemove={palette.length > 1}
              onColorChange={(next) => {
                const updated = [...palette];
                updated[index] = next;
                onPaletteChange(updated);
              }}
              onRemove={() => onPaletteChange(palette.filter((_, itemIndex) => itemIndex !== index))}
            />
          ))}
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          className="w-fit"
          onClick={() => onPaletteChange([...palette, '#ffffff'])}
        >
          <PlusIcon data-icon="inline-start" />
          Add color
        </Button>
      </div>
    </SidebarPanel>
  );
}
