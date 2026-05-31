import type { SketchListItem } from '@shared/sketch';
import { SketchBoardTile } from './SketchBoardTile';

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
  if (sketches.length === 0) {
    return (
      <div className="flex min-h-[420px] flex-1 items-center justify-center rounded-2xl border border-dashed border-border/70 bg-muted/20 p-8 text-center text-sm text-muted-foreground">
        No saved sketches yet. Create one from the sidebar.
      </div>
    );
  }

  return (
    <div className="min-h-[420px] flex-1 overflow-auto rounded-2xl border border-border/70 bg-muted/10 p-4">
      <div className="grid grid-cols-[repeat(auto-fill,minmax(140px,1fr))] gap-3">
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
  );
}
