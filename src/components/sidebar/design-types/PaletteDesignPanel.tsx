import type { ReactNode } from 'react';
import { PlusIcon, Trash2Icon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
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
          {palette.map((color) => (
            <span
              key={color}
              aria-hidden
              className="size-4 rounded-full ring-1 ring-white/15"
              style={{ backgroundColor: color }}
            />
          ))}
          <span className="text-xs text-muted-foreground tabular-nums">
            {palette.length} {palette.length === 1 ? 'color' : 'colors'}
          </span>
        </div>

        <div className="space-y-2">
          {palette.map((color, index) => (
            <div key={`${index}-${color}`} className="flex items-center gap-2">
              <Input
                type="color"
                aria-label={`Palette color ${index + 1}`}
                className="h-8 w-10 shrink-0 px-1"
                value={color}
                onChange={(event) => {
                  const next = [...palette];
                  next[index] = event.target.value;
                  onPaletteChange(next);
                }}
              />
              <span className="min-w-0 flex-1 truncate font-mono text-xs text-muted-foreground">
                {color}
              </span>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={`Remove palette color ${index + 1}`}
                disabled={palette.length <= 1}
                onClick={() => onPaletteChange(palette.filter((_, itemIndex) => itemIndex !== index))}
              >
                <Trash2Icon />
              </Button>
            </div>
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
