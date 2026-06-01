import { Link } from 'react-router-dom';
import { sketchTypes } from '@shared/sketch';
import type { SketchListItem } from '@shared/sketch';
import { getSketchStorageLabel } from '@shared/sketch';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

interface SketchSidebarItemProps {
  sketch: SketchListItem;
  isActive: boolean;
}

export function SketchSidebarItem({ sketch, isActive }: SketchSidebarItemProps) {
  const typeMeta = sketchTypes[sketch.type];
  const accentColor = sketch.params.palette[0] ?? sketch.params.fillColor;
  const hasDescription = Boolean(sketch.description.trim());

  return (
    <li>
      <Link
        to={`/sketches/${sketch.id}`}
        aria-current={isActive ? 'page' : undefined}
        className={cn(
          'group relative block rounded-xl border border-l-2 px-3 py-3 transition-all',
          'border-l-transparent hover:border-border/80 hover:bg-accent/35',
          isActive
            ? 'border-primary/35 border-l-primary bg-primary/10'
            : 'border-border/50 bg-card/40'
        )}
      >
        <div className="flex items-start gap-3">
          <span
            aria-hidden
            className={cn(
              'mt-1 size-3 shrink-0 rounded-full ring-1 ring-white/10',
              isActive && 'ring-primary/30'
            )}
            style={{ backgroundColor: accentColor }}
          />

          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex items-start justify-between gap-2">
              <p className="truncate text-sm font-medium leading-tight text-foreground">
                {sketch.name}
              </p>
              {sketch.editorMode === 'script' ? (
                <Badge variant="secondary" className="shrink-0 px-1.5 py-0 text-[10px] uppercase">
                  Script
                </Badge>
              ) : null}
              {sketch.editorMode === 'json' ? (
                <Badge variant="secondary" className="shrink-0 px-1.5 py-0 text-[10px] uppercase">
                  JSON
                </Badge>
              ) : null}
            </div>

            <p className="truncate font-mono text-[11px] text-muted-foreground">
              {getSketchStorageLabel(sketch.category)}/{sketch.id}.json
            </p>

            <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
              <Badge variant="outline" className="h-5 px-1.5 text-[10px] font-normal">
                {typeMeta?.label ?? sketch.type}
              </Badge>
              <span aria-hidden className="text-border">·</span>
              <span className="tabular-nums">
                {sketch.params.canvasWidth}×{sketch.params.canvasHeight}
              </span>
            </div>

            {hasDescription ? (
              <p className="line-clamp-2 text-xs leading-relaxed text-muted-foreground/90">
                {sketch.description}
              </p>
            ) : (
              <p className="line-clamp-2 text-xs leading-relaxed text-muted-foreground/70 italic">
                {typeMeta?.description ?? 'No description yet.'}
              </p>
            )}
          </div>
        </div>
      </Link>
    </li>
  );
}
