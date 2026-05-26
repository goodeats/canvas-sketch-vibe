import { LayoutGridIcon } from 'lucide-react';
import type { SketchDocument } from '@shared/sketch';

interface SketchBoardViewProps {
  sketches: SketchDocument[];
}

export function SketchBoardView({ sketches }: SketchBoardViewProps) {
  return (
    <div className="relative flex min-h-[420px] flex-1 flex-col items-center justify-center gap-4 overflow-hidden rounded-2xl border border-dashed border-border/70 bg-muted/20 p-8 text-center">
      <div className="flex size-12 items-center justify-center rounded-full border border-border/70 bg-background/70 text-muted-foreground">
        <LayoutGridIcon />
      </div>
      <div className="space-y-1">
        <p className="text-sm font-medium">Board mode — coming in the next pass</p>
        <p className="text-xs text-muted-foreground">
          Will lay out all {sketches.length} saved sketch{sketches.length === 1 ? '' : 'es'} on an infinite
          zoomable canvas. Hover a tile to reveal an eye icon, click to drill into Focus mode.
        </p>
      </div>
    </div>
  );
}
