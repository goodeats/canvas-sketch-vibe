import { Link } from 'react-router-dom';
import { resolvePrimaryPaletteColor, type SketchListItem } from '@shared/sketch';
import { Badge } from '@/components/ui/badge';
import { SidebarMenuButton, SidebarMenuItem } from '@/components/ui/sidebar';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger
} from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import {
  formatSketchListDate,
  getSketchEditorLabel,
  getSketchListTooltip
} from '../utils/sketch-list-display';
import { SketchSidebarItemDetails } from './sketch-sidebar-item-details';

interface SketchSidebarItemProps {
  sketch: SketchListItem;
  isActive: boolean;
}

function SketchName({ sketch }: { sketch: SketchListItem }) {
  const tooltip = getSketchListTooltip(sketch);

  if (!tooltip) {
    return (
      <span className="truncate font-medium leading-none">{sketch.name}</span>
    );
  }

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className="truncate font-medium leading-none">{sketch.name}</span>
      </TooltipTrigger>
      <TooltipContent side="top" className="max-w-[220px] text-pretty">
        {tooltip}
      </TooltipContent>
    </Tooltip>
  );
}

export function SketchSidebarItem({ sketch, isActive }: SketchSidebarItemProps) {
  const accentColor = resolvePrimaryPaletteColor(sketch.params.palette, sketch.params.fillColor);
  const editorLabel = getSketchEditorLabel(sketch.editorMode);
  const canvasLabel = `${sketch.params.canvasWidth}×${sketch.params.canvasHeight}`;
  const metaLabel = `${canvasLabel} · ${formatSketchListDate(sketch.updatedAt)}`;

  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        asChild
        isActive={isActive}
        size="lg"
        className={cn(
          'h-auto rounded-none py-2',
          isActive && 'border-l-2 border-l-primary bg-primary/10 data-active:bg-primary/10'
        )}
      >
        <Link
          to={`/sketches/${sketch.id}`}
          aria-current={isActive ? 'page' : undefined}
          className="flex min-w-0 items-center gap-2"
        >
          <span
            aria-hidden
            className="size-2 shrink-0 rounded-full ring-1 ring-white/15"
            style={{ backgroundColor: accentColor }}
          />

          <div className="min-w-0 flex-1 overflow-hidden group-data-[collapsible=icon]:hidden">
            <div className="flex min-w-0 items-center gap-1.5">
              <div className="min-w-0 flex-1">
                <SketchName sketch={sketch} />
              </div>
              {editorLabel ? (
                <Badge
                  variant="secondary"
                  className="h-5 shrink-0 px-1.5 text-[10px] uppercase"
                >
                  {editorLabel}
                </Badge>
              ) : null}
            </div>
            <span className="mt-0.5 block truncate text-xs font-normal text-muted-foreground">
              {metaLabel}
            </span>
          </div>
        </Link>
      </SidebarMenuButton>

      <SketchSidebarItemDetails sketch={sketch} />
    </SidebarMenuItem>
  );
}
