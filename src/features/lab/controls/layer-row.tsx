import type { LabIssue } from '@shared/rolls/lab';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  Copy,
  Ellipsis,
  Eye,
  EyeOff,
  GripVertical,
  Trash2
} from 'lucide-react';
import { type DragEvent, useEffect, useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';
import type { LayerDraft } from '../lab-draft';
import { LAB_EXPAND_LAYER_EVENT } from '../lab-focus';
import { MAX_LAYERS, MIN_LAYERS } from '../lab-layers';
import { LayerFields } from './layer-fields';

export function LayerRow({
  layer,
  index,
  count,
  engineVersion,
  recipeName,
  issues,
  hidden,
  dragging,
  dropTarget,
  dragActive,
  onChange,
  onToggleHidden,
  onDuplicate,
  onMoveUp,
  onMoveDown,
  onDelete,
  onDragStart,
  onDragEnd,
  onDragOver,
  onDrop
}: {
  layer: LayerDraft;
  index: number;
  count: number;
  engineVersion: string;
  recipeName: string | null;
  issues: LabIssue[];
  hidden: boolean;
  dragging: boolean;
  dropTarget: boolean;
  dragActive: boolean;
  onChange: (layer: LayerDraft) => void;
  onToggleHidden: () => void;
  onDuplicate: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onDelete: () => void;
  onDragStart: () => void;
  onDragEnd: () => void;
  onDragOver: () => void;
  onDrop: () => void;
}) {
  const [expanded, setExpanded] = useState(true);
  const bodyId = useId();
  const title = layer.name?.trim() || `Layer ${index + 1}`;

  useEffect(() => {
    function onExpand(event: Event) {
      const detail = (event as CustomEvent<{ index?: number }>).detail;
      if (detail?.index === index) setExpanded(true);
    }
    window.addEventListener(LAB_EXPAND_LAYER_EVENT, onExpand);
    return () => window.removeEventListener(LAB_EXPAND_LAYER_EVENT, onExpand);
  }, [index]);

  function handleDragStart(event: DragEvent<HTMLButtonElement>) {
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', String(index));
    onDragStart();
  }

  function handleDragOver(event: DragEvent<HTMLElement>) {
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    onDragOver();
  }

  function handleDrop(event: DragEvent<HTMLElement>) {
    event.preventDefault();
    onDrop();
  }

  return (
    <section
      className={cn(
        'flex min-w-0 flex-col overflow-hidden rounded-xl border bg-card/40',
        hidden && 'opacity-60',
        dragging && 'opacity-40',
        dropTarget && 'ring-2 ring-ring'
      )}
      data-lab-path={`layers.${index}`}
      aria-label={`Layer ${index + 1}`}
      onDragOver={dragActive ? handleDragOver : undefined}
      onDrop={dragActive ? handleDrop : undefined}
    >
      <div className="flex min-w-0 items-center gap-0.5 p-1">
        <Button
          type="button"
          variant="ghost"
          draggable
          className="min-h-11 min-w-11 cursor-grab active:cursor-grabbing"
          aria-label={`Drag layer ${index + 1} to reorder`}
          title="Drag to reorder"
          onDragStart={handleDragStart}
          onDragEnd={onDragEnd}
        >
          <GripVertical />
        </Button>
        <Button
          type="button"
          variant="ghost"
          className="min-h-11 min-w-11"
          aria-pressed={!hidden}
          aria-label={hidden ? `Show layer ${index + 1}` : `Hide layer ${index + 1}`}
          onClick={onToggleHidden}
        >
          {hidden ? <EyeOff /> : <Eye />}
        </Button>
        <button
          type="button"
          className="flex min-h-11 min-w-0 flex-1 items-center gap-1 rounded-lg px-1.5 text-left hover:bg-muted focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          aria-expanded={expanded}
          aria-controls={bodyId}
          onClick={() => setExpanded((value) => !value)}
        >
          <ChevronDown
            className={cn('size-4 shrink-0 transition-transform', expanded ? undefined : '-rotate-90')}
          />
          <span className="min-w-0 truncate font-medium text-sm">{title}</span>
        </button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              className="min-h-11 min-w-11"
              aria-label={`Layer ${index + 1} actions`}
            >
              <Ellipsis />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem className="min-h-11" disabled={count >= MAX_LAYERS} onSelect={onDuplicate}>
              <Copy />
              Duplicate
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
      </div>
      {expanded ? (
        <div id={bodyId} className="flex min-w-0 flex-col gap-3 border-t p-3 pt-4">
          <LayerFields
            layer={layer}
            index={index}
            engineVersion={engineVersion}
            recipeName={recipeName}
            issues={issues}
            onChange={onChange}
          />
        </div>
      ) : null}
    </section>
  );
}
