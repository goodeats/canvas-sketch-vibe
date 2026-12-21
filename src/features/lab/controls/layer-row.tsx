import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ClipboardCopy,
  ClipboardPaste,
  Copy,
  Ellipsis,
  Eye,
  EyeOff,
  GripVertical,
  Trash2
} from 'lucide-react';
import type { PointerEvent } from 'react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu';
import { ControlTooltip, IconButton } from '@/components/ui/icon-button';
import { cn } from '@/lib/utils';
import type { LayerDraft } from '../lab-draft';
import { MAX_LAYERS, MIN_LAYERS } from '../lab-layers';

export function layerTitle(layer: LayerDraft, index: number) {
  return layer.name?.trim() || `Layer ${index + 1}`;
}

export function LayerRow({
  layer,
  index,
  count,
  hidden,
  expanded,
  bodyId,
  dragging,
  dropSide,
  moved,
  onToggleExpanded,
  onToggleHidden,
  onDuplicate,
  onCopy,
  onPaste,
  onMoveUp,
  onMoveDown,
  onDelete,
  onDragStart
}: {
  layer: LayerDraft;
  index: number;
  count: number;
  hidden: boolean;
  expanded: boolean;
  bodyId: string;
  dragging: boolean;
  dropSide: 'before' | 'after' | null;
  moved: boolean;
  onToggleExpanded: () => void;
  onToggleHidden: () => void;
  onDuplicate: () => void;
  onCopy: () => void;
  onPaste: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onDelete: () => void;
  onDragStart: (event: PointerEvent<HTMLSpanElement>) => void;
}) {
  const title = layerTitle(layer, index);
  const layoutLabel = Array.isArray(layer.designs.layouts)
    ? `layouts×${layer.designs.layouts.length}`
    : layer.designs.layout.style;
  const fillLabel = Array.isArray(layer.designs.fills)
    ? `fills×${layer.designs.fills.length}`
    : layer.designs.fill.basis;
  const subtitle = `${layoutLabel} · ${fillLabel}`;
  const grip = (
    <span
      className={cn(
        'grid min-h-11 min-w-11 lg:pointer-fine:min-h-9 lg:pointer-fine:min-w-9 shrink-0 place-items-center text-muted-foreground',
        count > 1 && 'touch-none cursor-grab select-none active:cursor-grabbing'
      )}
      data-layer-drag-handle
      aria-hidden="true"
      onPointerDown={onDragStart}
    >
      <GripVertical className="size-4" />
    </span>
  );

  return (
    <section
      className={cn(
        'relative flex min-w-0 scroll-mt-48 items-center gap-0.5 rounded-xl border bg-card/40 p-1 lg:pointer-fine:py-0.5',
        expanded && 'border-ring/50 bg-muted/40',
        hidden && 'opacity-60',
        dragging && 'opacity-40',
        moved && 'ring-2 ring-ring'
      )}
      data-lab-path={`layers.${index}`}
      aria-label={`Layer ${index + 1}`}
    >
      {dropSide ? (
        <div
          aria-hidden="true"
          data-layer-drop={dropSide}
          className={cn(
            'pointer-events-none absolute inset-x-0 z-10 h-0.5 rounded-full bg-ring',
            dropSide === 'before' ? '-top-1' : '-bottom-1'
          )}
        />
      ) : null}
      {count > 1 ? <ControlTooltip label="Drag to reorder">{grip}</ControlTooltip> : grip}
      <IconButton
        type="button"
        variant="ghost"
        className="lg:pointer-fine:min-h-9 lg:pointer-fine:min-w-9 lg:pointer-fine:px-2 max-sm:px-1.5"
        aria-pressed={!hidden}
        label={hidden ? `Show layer ${index + 1}` : `Hide layer ${index + 1}`}
        onClick={onToggleHidden}
      >
        {hidden ? <EyeOff /> : <Eye />}
        <span className="sm:hidden">{hidden ? 'Show' : 'Hide'}</span>
      </IconButton>
      <button
        type="button"
        className="flex min-h-11 lg:pointer-fine:min-h-9 min-w-0 flex-1 items-center gap-1 rounded-lg px-1.5 text-left hover:bg-muted focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        aria-expanded={expanded}
        aria-controls={expanded ? bodyId : undefined}
        onClick={onToggleExpanded}
      >
        <ChevronDown
          className={cn('size-4 shrink-0 transition-transform', expanded ? undefined : '-rotate-90')}
        />
        <span className="min-w-0">
          <span className="block truncate font-medium text-sm">{title}</span>
          <span className="block truncate text-muted-foreground text-xs">{subtitle}</span>
        </span>
      </button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <IconButton
            type="button"
            variant="ghost"
            className="lg:pointer-fine:min-h-9 lg:pointer-fine:min-w-9 lg:pointer-fine:px-2 max-sm:px-1.5"
            label={`Layer ${index + 1} actions`}
          >
            <Ellipsis />
            <span className="sm:hidden">Actions</span>
          </IconButton>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem className="min-h-11" disabled={count >= MAX_LAYERS} onSelect={onDuplicate}>
            <Copy />
            Duplicate
          </DropdownMenuItem>
          <DropdownMenuItem className="min-h-11" onSelect={onCopy}>
            <ClipboardCopy />
            Copy layer
          </DropdownMenuItem>
          <DropdownMenuItem className="min-h-11" onSelect={onPaste}>
            <ClipboardPaste />
            Paste
          </DropdownMenuItem>
          <DropdownMenuItem className="min-h-11" disabled={index === 0} onSelect={onMoveUp}>
            <ArrowUp />
            Move up
          </DropdownMenuItem>
          <DropdownMenuItem className="min-h-11" disabled={index === count - 1} onSelect={onMoveDown}>
            <ArrowDown />
            Move down
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            className="min-h-11"
            variant="destructive"
            disabled={count <= MIN_LAYERS}
            onSelect={onDelete}
          >
            <Trash2 />
            Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </section>
  );
}
