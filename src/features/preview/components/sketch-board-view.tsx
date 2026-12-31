import type { SketchListItem } from '@shared/sketch';
import { useMemo } from 'react';
import { PanZoomCanvas } from '@/components/canvas/pan-zoom-canvas';
import { resolveBoardGridColumns } from '../utils/board-layout';
import { SketchBoardTile } from './sketch-board-tile';

const BOARD_TILE_WIDTH_PX = 160;
const BOARD_GRID_GAP_PX = 24;
const BOARD_CANVAS_PADDING_PX = 64;

interface SketchBoardViewProps {
  sketches: SketchListItem[];
  selectedSketchId?: string;
  onSelectSketch: (sketchId: string) => void;
  onOpenInFocus: (sketchId: string) => void;
}

export function SketchBoardView({
  sketches,
  selectedSketchId,
  onSelectSketch,
  onOpenInFocus
}: SketchBoardViewProps) {
  const gridColumns = useMemo(() => resolveBoardGridColumns(sketches.length), [sketches.length]);

  if (sketches.length === 0) {
    return (
      <div className="flex min-h-[420px] flex-1 items-center justify-center rounded-2xl border border-dashed border-border/70 bg-muted/20 p-8 text-center text-sm text-muted-foreground">
        No saved sketches yet. Create one from the sidebar.
      </div>
    );
  }

  return (
    <PanZoomCanvas
      className="min-h-[420px] flex-1 rounded-2xl border border-border/70 bg-muted/10"
      label="Sketch board"
      controlsLabel="Board zoom controls"
      minScale={0.1}
      maxScale={2.5}
    >
      <div
        data-board-view
        className="bg-[radial-gradient(circle_at_center,transparent_0%,transparent_55%,hsl(var(--muted)/0.35)_100%)]"
        style={{ padding: BOARD_CANVAS_PADDING_PX }}
      >
        <div
          className="grid items-start"
          style={{
            gridTemplateColumns: `repeat(${gridColumns}, ${BOARD_TILE_WIDTH_PX}px)`,
            gap: BOARD_GRID_GAP_PX
          }}
        >
          {sketches.map((sketch) => (
            <SketchBoardTile
              key={sketch.id}
              sketch={sketch}
              isSelected={sketch.id === selectedSketchId}
              onSelect={() => onSelectSketch(sketch.id)}
              onOpenInFocus={() => onOpenInFocus(sketch.id)}
            />
          ))}
        </div>
      </div>
    </PanZoomCanvas>
  );
}
