import { Eye, EyeOff, GripVertical, Minus } from 'lucide-react';
import type { PointerEvent, ReactNode } from 'react';
import { ControlTooltip, IconButton } from '@/components/ui/icon-button';
import { cn } from '@/lib/utils';
import type { DesignStackMode } from '../lab-design-stacks';
import type { DesignStackSummary } from './design-stack-summary';

export function DesignStackRow({
  index,
  summary,
  mode,
  hidden,
  active,
  expanded,
  bodyId,
  canReorder,
  canRemove,
  canHide,
  dragging,
  dropSide,
  onToggleExpanded,
  onToggleHidden,
  onRemove,
  onDragStart,
  children
}: {
  index: number;
  summary: DesignStackSummary;
  mode: DesignStackMode;
  hidden: boolean;
  active: boolean;
  expanded: boolean;
  bodyId: string;
  canReorder: boolean;
  canRemove: boolean;
  canHide: boolean;
  dragging: boolean;
  dropSide: 'before' | 'after' | null;
  onToggleExpanded: () => void;
  onToggleHidden: () => void;
  onRemove: () => void;
  onDragStart: (event: PointerEvent<HTMLSpanElement>) => void;
  children?: ReactNode;
}) {
  const grip = (
    <span
      className={cn(
        'grid min-h-11 min-w-11 shrink-0 place-items-center text-muted-foreground',
        canReorder && 'touch-none cursor-grab select-none active:cursor-grabbing'
      )}
      data-design-stack-drag-handle
      aria-hidden="true"
      onPointerDown={canReorder ? onDragStart : undefined}
    >
      <GripVertical className="size-4" />
    </span>
  );

  return (
    <div
      className={cn(
        'relative min-w-0 rounded-lg border bg-card/30',
        expanded && 'border-ring/40 bg-muted/30',
        hidden && 'opacity-55',
        dragging && 'opacity-40',
        mode === 'active' && active && !hidden && 'ring-1 ring-ring/60'
      )}
      data-design-stack-row={index}
      data-design-stack-active={active && !hidden ? 'true' : undefined}
      data-design-stack-hidden={hidden ? 'true' : undefined}
    >
      {dropSide ? (
        <div
          aria-hidden="true"
          data-design-stack-drop={dropSide}
          className={cn(
            'pointer-events-none absolute inset-x-0 z-10 h-0.5 rounded-full bg-ring',
            dropSide === 'before' ? '-top-1' : '-bottom-1'
          )}
        />
      ) : null}
      <div className="flex min-w-0 items-center gap-0.5 p-0.5">
        {canReorder ? <ControlTooltip label="Drag to reorder">{grip}</ControlTooltip> : grip}
        <IconButton
          type="button"
          variant="ghost"
          className="max-sm:px-1.5"
          aria-pressed={!hidden}
          disabled={!canHide && !hidden}
          label={hidden ? `Show entry ${index + 1}` : `Hide entry ${index + 1}`}
          onClick={onToggleHidden}
        >
          {hidden ? <EyeOff /> : <Eye />}
        </IconButton>
        <button
          type="button"
          className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-md px-1.5 text-left hover:bg-muted focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          aria-expanded={expanded}
          aria-controls={expanded ? bodyId : undefined}
          data-design-stack-select
          onClick={onToggleExpanded}
        >
          {summary.swatch !== undefined ? (
            <span
              className="size-4 shrink-0 rounded-sm border border-hairline"
              style={
                summary.swatch
                  ? {
                      backgroundColor: summary.swatch,
                      opacity: summary.opacity ?? 1
                    }
                  : undefined
              }
              aria-hidden="true"
            />
          ) : null}
          <span className="min-w-0">
            <span className="block truncate font-medium text-sm">{summary.title}</span>
            {summary.detail ? <span className="block truncate text-xs">{summary.detail}</span> : null}
          </span>
          {mode === 'active' && active && !hidden ? (
            <span className="ml-auto shrink-0 rounded-sm bg-muted px-1.5 py-0.5 font-medium text-[10px] uppercase tracking-wide">
              Active
            </span>
          ) : null}
          {mode === 'paint' && !hidden ? (
            <span className="ml-auto shrink-0 font-medium text-[10px] uppercase tracking-wide">Pass</span>
          ) : null}
        </button>
        <IconButton
          type="button"
          variant="ghost"
          className="max-sm:px-1.5"
          disabled={!canRemove}
          label={`Remove entry ${index + 1}`}
          onClick={onRemove}
        >
          <Minus />
        </IconButton>
      </div>
      {expanded && children ? (
        <div id={bodyId} className="flex min-w-0 flex-col gap-2 border-t px-2.5 py-2">
          {children}
        </div>
      ) : null}
    </div>
  );
}
