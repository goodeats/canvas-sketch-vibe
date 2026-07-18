import { useFormContext } from 'react-hook-form';
import type { SketchDraft, SketchListItem } from '@shared/sketch';
import { Badge } from '@/components/ui/badge';
import { useResolvedActiveLayerParams } from './panels/use-layer-group-params-prefix';
import { SketchMetadataPopover } from './sketch-metadata-popover';
import { formatSketchSceneSummary } from './sketch-scene-summary';

interface SketchEditorHeaderProps {
  displayName: string;
  selectedSketch: SketchListItem | null;
}

export function SketchEditorHeader({ displayName, selectedSketch }: SketchEditorHeaderProps) {
  const form = useFormContext<SketchDraft>();
  const type = form.watch('type');
  const resolvedParams = useResolvedActiveLayerParams();
  const sceneSummary = formatSketchSceneSummary(type, resolvedParams);

  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-2">
        <p className="min-w-0 flex-1 truncate text-sm font-medium" title={displayName}>
          {displayName}
        </p>
        <Badge variant="outline" className="shrink-0">
          {selectedSketch ? `${selectedSketch.id}.json` : 'Unsaved'}
        </Badge>
        <SketchMetadataPopover />
      </div>
      <Badge
        variant="secondary"
        className="max-w-full truncate font-normal"
        title={sceneSummary}
      >
        {sceneSummary}
      </Badge>
    </div>
  );
}
