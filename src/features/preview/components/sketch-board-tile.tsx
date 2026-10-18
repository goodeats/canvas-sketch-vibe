import {
  resolvePrimaryPaletteColor,
  type SketchListItem,
  sketchColorToCss,
  visiblePaletteColors
} from '@shared/sketch';
import { EyeIcon } from 'lucide-react';
import type { CSSProperties } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

interface SketchBoardTileProps {
  sketch: SketchListItem;
  isSelected: boolean;
  onSelect: () => void;
  onOpenInFocus: () => void;
}

function buildThumbnailStyle(sketch: SketchListItem): CSSProperties {
  const { backgroundTop, backgroundBottom, palette } = sketch.params;
  const accent = resolvePrimaryPaletteColor(palette, backgroundTop);

  return {
    background: `radial-gradient(circle at 20% 15%, ${accent}55 0%, transparent 45%), linear-gradient(160deg, ${backgroundTop} 0%, ${backgroundBottom} 100%)`
  };
}

export function SketchBoardTile({ sketch, isSelected, onSelect, onOpenInFocus }: SketchBoardTileProps) {
  const palette = visiblePaletteColors(sketch.params.palette).slice(0, 5);

  return (
    <article
      className={`group relative flex flex-col overflow-hidden rounded-xl border bg-card/90 shadow-sm transition-colors ${
        isSelected ? 'border-primary/60 ring-1 ring-primary/30' : 'border-border/70 hover:border-border'
      }`}
    >
      <button
        type="button"
        className="relative flex aspect-[9/16] w-full flex-col p-3 text-left"
        onClick={onSelect}
      >
        <div className="absolute inset-0" style={buildThumbnailStyle(sketch)} />
        <div className="relative z-10 flex flex-wrap gap-1">
          {palette.map((entry) => (
            <span
              key={entry.id}
              className="size-2.5 rounded-full border border-white/20 shadow-sm"
              style={{ backgroundColor: sketchColorToCss(entry.color) }}
            />
          ))}
        </div>
        <div className="relative z-10 mt-auto space-y-1">
          <p className="truncate text-sm font-medium text-foreground">{sketch.name}</p>
          <Badge variant="outline" className="bg-background/70 text-[10px]">
            {sketch.type}
          </Badge>
        </div>
      </button>
      <Button
        type="button"
        variant="secondary"
        size="icon-sm"
        className="absolute right-2 top-2 opacity-0 shadow-sm transition-opacity group-hover:opacity-100 group-focus-within:opacity-100"
        aria-label={`Open ${sketch.name} in focus view`}
        onClick={(event) => {
          event.stopPropagation();
          onOpenInFocus();
        }}
      >
        <EyeIcon className="size-3.5" />
      </Button>
    </article>
  );
}
