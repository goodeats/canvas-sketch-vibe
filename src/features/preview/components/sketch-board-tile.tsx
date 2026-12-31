import {
  resolvePrimaryPaletteColor,
  type SketchListItem,
  sketchColorToCss,
  visiblePaletteColors
} from '@shared/sketch';
import { EyeIcon, Loader2Icon } from 'lucide-react';
import type { CSSProperties } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useSketchThumbnail } from '../hooks/use-sketch-thumbnail';
import { resolveSketchThumbnailSize } from '../thumbnails/sketch-thumbnail-key';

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
  const { containerRef, src, status } = useSketchThumbnail(sketch);
  const aspectWidth = Math.max(1, sketch.params.canvasWidth);
  const aspectHeight = Math.max(1, sketch.params.canvasHeight);
  const thumbnailSize = resolveSketchThumbnailSize(aspectWidth, aspectHeight);

  return (
    <article
      className={`group relative flex flex-col overflow-hidden rounded-xl border bg-card/90 shadow-sm transition-colors has-[button:focus-visible]:outline-2 has-[button:focus-visible]:outline-offset-[-2px] has-[button:focus-visible]:outline-ring ${
        isSelected ? 'border-primary/60 ring-1 ring-primary/30' : 'border-border/70 hover:border-border'
      }`}
      data-sketch-board-tile
    >
      <button
        type="button"
        className="absolute inset-0 z-0 rounded-xl outline-none"
        aria-label={`Select ${sketch.name}`}
        onClick={onSelect}
      />
      <div className="pointer-events-none relative z-10 flex flex-col">
        <div
          ref={containerRef}
          className="relative flex w-full items-center justify-center overflow-hidden"
          style={{ aspectRatio: `${aspectWidth} / ${aspectHeight}` }}
          data-thumbnail-status={status}
          aria-busy={status === 'loading'}
        >
          <div className="absolute inset-0" style={buildThumbnailStyle(sketch)} />
          {src ? (
            <img
              src={src}
              alt=""
              width={thumbnailSize.width}
              height={thumbnailSize.height}
              draggable={false}
              decoding="async"
              data-sketch-thumbnail
              className="relative size-full object-contain"
            />
          ) : null}
          {status === 'loading' ? (
            <span className="relative grid size-8 place-items-center rounded-full bg-background/70 text-muted-foreground shadow-sm">
              <Loader2Icon aria-hidden="true" className="size-4 animate-spin" />
              <span className="sr-only">Loading preview</span>
            </span>
          ) : null}
        </div>
        <div className="relative flex flex-col gap-1 p-3 pt-2">
          <div className="flex items-start gap-2">
            <p className="min-w-0 flex-1 truncate pt-1 text-sm font-medium text-foreground">{sketch.name}</p>
            <Button
              type="button"
              variant="secondary"
              size="icon"
              className="pointer-events-auto size-11 shrink-0 shadow-sm"
              aria-label={`Open ${sketch.name} in focus view`}
              onClick={onOpenInFocus}
            >
              <EyeIcon className="size-4" />
            </Button>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge
              variant="outline"
              className="max-w-full overflow-hidden text-ellipsis whitespace-nowrap text-[10px]"
            >
              {sketch.type}
            </Badge>
            <span aria-hidden="true" className="flex gap-1">
              {palette.map((entry) => (
                <span
                  key={entry.id}
                  className="size-2.5 rounded-full border border-white/20 shadow-sm"
                  style={{ backgroundColor: sketchColorToCss(entry.color) }}
                />
              ))}
            </span>
          </div>
        </div>
      </div>
    </article>
  );
}
