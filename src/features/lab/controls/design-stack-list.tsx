import { Plus } from 'lucide-react';
import { type PointerEvent, type ReactNode, useEffect, useId, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { IconButton } from '@/components/ui/icon-button';
import { cn } from '@/lib/utils';
import {
  activeDesignStackIndex,
  addDesignStackEntry,
  canHideDesignStackEntry,
  canRemoveDesignStackEntry,
  type DesignStackKind,
  designStackIsEmpty,
  designStackLimit,
  designStackMode,
  designStackRows,
  ensureDesignStack,
  getDesignStack,
  hasDesignStack,
  moveDesignStackEntry,
  removeDesignStackEntry,
  toggleDesignStackHidden
} from '../lab-design-stacks';
import type { LayerDraft } from '../lab-draft';
import { DesignStackRow } from './design-stack-row';
import { summarizeDesignStackEntry } from './design-stack-summary';
import type { EditLayer } from './layer-group-props';

type StackDrag = {
  from: number;
  pointer: number;
  startY: number;
  y: number;
};

function scrollContainer(list: HTMLElement | null) {
  for (let element = list?.parentElement; element; element = element.parentElement) {
    if (/auto|scroll/.test(getComputedStyle(element).overflowY)) return element;
  }
  return null;
}

export function DesignStackList({
  kind,
  layer,
  edit,
  className,
  onAdd,
  renderEntry
}: {
  kind: DesignStackKind;
  layer: LayerDraft;
  edit: EditLayer;
  className?: string;
  /** Replace the default add-entry mutation (used to open the photo picker for an empty image stack). */
  onAdd?: () => void;
  renderEntry: (index: number, expanded: boolean) => ReactNode;
}) {
  const mode = designStackMode(kind);
  const rows = designStackRows(layer, kind);
  const limit = designStackLimit(kind);
  const realList = hasDesignStack(layer, kind);
  const activeIndex = activeDesignStackIndex(layer, kind);
  const [expandedIndex, setExpandedIndex] = useState<number | null>(() =>
    mode === 'active' ? (activeIndex ?? rows.length - 1) : rows.length - 1
  );
  const [drop, setDrop] = useState<{ from: number; to: number } | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const drag = useRef<StackDrag | null>(null);
  const frame = useRef(0);
  const bodyId = useId();

  useEffect(() => {
    if (expandedIndex !== null && expandedIndex >= rows.length) {
      setExpandedIndex(rows.length > 0 ? rows.length - 1 : null);
    }
  }, [expandedIndex, rows.length]);

  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  function destination({ from, y }: StackDrag) {
    return Array.from(listRef.current?.children ?? []).filter((element, index) => {
      if (index === from) return false;
      const rect = element.getBoundingClientRect();
      return y >= rect.top + rect.height / 2;
    }).length;
  }

  function updateDrag() {
    const active = drag.current;
    if (!active) return;
    const scroller = scrollContainer(listRef.current);
    const bounds = scroller?.getBoundingClientRect();
    if (bounds && scroller) {
      const top = Math.max(bounds.top, 0);
      const bottom = Math.min(bounds.bottom, window.innerHeight);
      if (active.y < top + 32) scroller.scrollTop -= 10;
      else if (active.y > bottom - 32) scroller.scrollTop += 10;
    }
    const to = destination(active);
    setDrop((current) =>
      current?.from === active.from && current.to === to ? current : { from: active.from, to }
    );
    frame.current = requestAnimationFrame(updateDrag);
  }

  function startDrag(index: number, event: PointerEvent<HTMLSpanElement>) {
    if (rows.length < 2 || !event.isPrimary || event.button !== 0 || drag.current) return;
    if (!realList) {
      edit((next) => ensureDesignStack(next, kind));
    }
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = {
      from: index,
      pointer: event.pointerId,
      startY: event.clientY,
      y: event.clientY
    };
  }

  function trackDrag(event: PointerEvent<HTMLDivElement>) {
    const active = drag.current;
    if (!active || event.pointerId !== active.pointer) return;
    active.y = event.clientY;
    if (!frame.current && Math.abs(active.startY - active.y) >= 4) updateDrag();
  }

  function endDrag(event: PointerEvent<HTMLDivElement>, apply: boolean) {
    const active = drag.current;
    if (!active || event.pointerId !== active.pointer) return;
    if (apply && frame.current) {
      const to = destination({ ...active, y: event.clientY });
      edit((next) => {
        ensureDesignStack(next, kind);
        moveDesignStackEntry(next, kind, active.from, to);
      });
      setExpandedIndex(to);
    }
    cancelAnimationFrame(frame.current);
    frame.current = 0;
    drag.current = null;
    setDrop(null);
  }

  function addEntry() {
    if (onAdd) {
      onAdd();
      return;
    }
    edit((next) => {
      const nextIndex = addDesignStackEntry(next, kind, {
        duplicateIndex: expandedIndex ?? undefined
      });
      if (nextIndex >= 0) setExpandedIndex(nextIndex);
    });
  }

  const atLimit = (getDesignStack(layer, kind)?.length ?? rows.length) >= limit;
  const empty = designStackIsEmpty(layer, kind);

  return (
    <div className={cn('flex min-w-0 flex-col gap-1.5', className)} data-design-stack={kind}>
      <div className="flex items-center justify-between gap-2">
        <p className="text-muted-foreground text-xs">
          {mode === 'paint'
            ? 'All visible paints are drawn, bottom to top.'
            : 'Only the top visible one is used. Others are saved alternatives.'}
        </p>
        <span data-design-stack-add={kind}>
          <IconButton
            type="button"
            variant="ghost"
            className="min-h-11 min-w-11"
            disabled={atLimit}
            label={`Add ${kind.slice(0, -1)}`}
            onClick={addEntry}
          >
            <Plus />
          </IconButton>
        </span>
      </div>
      {empty ? (
        <Button
          type="button"
          variant="outline"
          className="min-h-11"
          data-design-stack-empty={kind}
          onClick={addEntry}
        >
          <Plus />
          Add {kind.slice(0, -1)}
        </Button>
      ) : null}
      <div
        ref={listRef}
        className="flex flex-col gap-1"
        onPointerMove={trackDrag}
        onPointerUp={(event) => endDrag(event, true)}
        onPointerCancel={(event) => endDrag(event, false)}
        onLostPointerCapture={(event) => endDrag(event, false)}
      >
        {rows.map((entry, index) => {
          const hidden = entry.hidden === true;
          const active = mode === 'active' && activeIndex === index;
          const expanded = expandedIndex === index;
          const canRemove = realList ? canRemoveDesignStackEntry(layer, kind) : false;
          const canHide = realList
            ? canHideDesignStackEntry(layer, kind, index) || hidden
            : mode !== 'active' || rows.length > 1;
          return (
            <DesignStackRow
              key={typeof entry.id === 'string' ? entry.id : `${kind}-${index}`}
              index={index}
              summary={summarizeDesignStackEntry(kind, entry, index)}
              mode={mode}
              hidden={hidden}
              active={active || (!realList && mode === 'active')}
              expanded={expanded}
              bodyId={`${bodyId}-${index}`}
              canReorder={rows.length > 1}
              canRemove={Boolean(canRemove)}
              canHide={canHide}
              dragging={drop?.from === index}
              dropSide={
                drop?.to === index && drop.from !== index ? (drop.from < index ? 'after' : 'before') : null
              }
              onToggleExpanded={() => setExpandedIndex(expanded ? null : index)}
              onToggleHidden={() =>
                edit((next) => {
                  ensureDesignStack(next, kind);
                  // After promoting a singular, add a second visible entry so
                  // required lists can hide the original without going empty.
                  if (!realList && designStackMode(kind) === 'active') {
                    addDesignStackEntry(next, kind);
                  }
                  toggleDesignStackHidden(next, kind, index);
                })
              }
              onRemove={() =>
                edit((next) => {
                  removeDesignStackEntry(next, kind, index);
                  setExpandedIndex((current) => {
                    if (current === null) return null;
                    if (current === index) return Math.max(0, index - 1);
                    if (current > index) return current - 1;
                    return current;
                  });
                })
              }
              onDragStart={(event) => startDrag(index, event)}
            >
              {renderEntry(index, expanded)}
            </DesignStackRow>
          );
        })}
      </div>
    </div>
  );
}
