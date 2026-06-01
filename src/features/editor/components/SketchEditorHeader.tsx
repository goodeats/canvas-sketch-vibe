import type { SketchListItem } from '@shared/sketch';
import { Badge } from '@/components/ui/badge';
import { SketchMetadataPopover } from './SketchMetadataPopover';

interface SketchEditorHeaderProps {
  displayName: string;
  selectedSketch: SketchListItem | null;
}

export function SketchEditorHeader({ displayName, selectedSketch }: SketchEditorHeaderProps) {
  return (
    <div className="flex items-center gap-2">
      <p className="min-w-0 flex-1 truncate text-sm font-medium" title={displayName}>
        {displayName}
      </p>
      <Badge variant="outline" className="shrink-0">
        {selectedSketch ? `${selectedSketch.id}.json` : 'Unsaved'}
      </Badge>
      <SketchMetadataPopover />
    </div>
  );
}
