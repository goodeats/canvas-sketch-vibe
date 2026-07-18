import { MoreHorizontalIcon } from 'lucide-react';
import { sketchTypes } from '@shared/sketch';
import type { SketchListItem } from '@shared/sketch';
import { getSketchStorageLabel } from '@shared/sketch';
import {
  Popover,
  PopoverContent,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger
} from '@/components/ui/popover';
import { SidebarMenuAction } from '@/components/ui/sidebar';
import {
  formatSketchUpdatedAt,
  getSketchEditorLabel,
  getSketchListDescription
} from '../utils/sketch-list-display';

interface SketchSidebarItemDetailsProps {
  sketch: SketchListItem;
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex gap-3 text-xs">
      <span className="w-14 shrink-0 text-muted-foreground">{label}</span>
      <span className="min-w-0 flex-1 break-words text-foreground">{value}</span>
    </div>
  );
}

export function SketchSidebarItemDetails({ sketch }: SketchSidebarItemDetailsProps) {
  const typeMeta = sketchTypes[sketch.type];
  const storagePath = `${getSketchStorageLabel(sketch.category)}/${sketch.id}.json`;
  const editorLabel = getSketchEditorLabel(sketch.editorMode) ?? 'Form';

  return (
    <Popover>
      <SidebarMenuAction
        showOnHover
        asChild
        className="top-1/2 -translate-y-1/2 peer-data-[size=lg]/menu-button:top-1/2"
      >
        <PopoverTrigger
          aria-label={`Details for ${sketch.name}`}
          onClick={(event) => event.stopPropagation()}
        >
          <MoreHorizontalIcon />
        </PopoverTrigger>
      </SidebarMenuAction>
      <PopoverContent align="end" className="w-72" onClick={(event) => event.stopPropagation()}>
        <PopoverHeader>
          <PopoverTitle className="truncate">{sketch.name}</PopoverTitle>
        </PopoverHeader>
        <div className="space-y-3">
          <p className="text-xs leading-relaxed text-muted-foreground">
            {getSketchListDescription(sketch)}
          </p>
          <div className="space-y-2 border-t border-border/60 pt-3">
            <DetailRow label="Type" value={typeMeta?.label ?? sketch.type} />
            <DetailRow
              label="Size"
              value={`${sketch.params.canvasWidth}×${sketch.params.canvasHeight}`}
            />
            <DetailRow label="Editor" value={editorLabel} />
            <DetailRow label="File" value={storagePath} />
            <DetailRow label="Updated" value={formatSketchUpdatedAt(sketch.updatedAt)} />
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
