import { engineVersionAtLeast } from '@canvas-sketch-vibe/triangle-core';
import type { LabIssue } from '@shared/rolls/lab';
import { ArrowUp, Plus } from 'lucide-react';
import { type PointerEvent, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Button } from '@/components/ui/button';
import type { LayerDraft, RecipeDraft } from '../lab-draft';
import { LAB_EXPAND_LAYER_EVENT } from '../lab-focus';
import { MAX_LAYERS } from '../lab-layers';
import { editorLayer, expandedLayers, OVERALL } from '../lab-shared';
import { blankLayerSwatchHidden, type LayerSwatchHidden, type SwatchField } from '../lab-swatches';
import { type LabInspectorState, LayerFields, type LayerSection } from './layer-fields';
import { LayerRow, layerTitle } from './layer-row';

type LayerDrag = {
  from: number;
  pointer: number;
  startY: number;
  y: number;
  scroller: HTMLElement | null;
};

function scrollContainer(list: HTMLElement | null) {
  for (let element = list?.parentElement; element; element = element.parentElement) {
    if (/auto|scroll/.test(getComputedStyle(element).overflowY)) return element;
  }
  return null;
}

export function LayerList({
  pane,
  pieceActive,
  recipe,
  layerKeys,
  hidden,
  swatchHidden,
  inspector: { selectedKey, openSections },
  onSelectLayer,
  onSectionToggle,
  engineVersion,
  recipeName,
  issues,
  onLayerChange,
  onSwatchHiddenChange,
  onToggleHidden,
  onDuplicate,
  onCopyLayer,
  onPasteAt,
  onMove,
  onDelete,
  onAdd
}: {
  pane: HTMLElement | null;
  pieceActive: boolean;
  recipe: RecipeDraft;
  layerKeys: string[];
  hidden: boolean[];
  swatchHidden: LayerSwatchHidden[];
  inspector: LabInspectorState;
  onSelectLayer: (key: string | null) => void;
  onSectionToggle: (section: LayerSection, open: boolean) => void;
  engineVersion: string;
  recipeName: string | null;
  issues: LabIssue[];
  onLayerChange: (index: number, layer: LayerDraft) => void;
  onSwatchHiddenChange: (index: number, field: SwatchField, hidden: boolean[]) => void;
  onToggleHidden: (index: number) => void;
  onDuplicate: (index: number) => void;
  onCopyLayer: (index: number) => void;
  onPasteAt: (index: number) => void;
  onMove: (from: number, to: number) => void;
  onDelete: (index: number) => void;
  onAdd: () => void;
}) {
  const [drop, setDrop] = useState<{ from: number; to: number } | null>(null);
  const [moved, setMoved] = useState<{ key: string; to: number; message: string } | null>(null);
  const rows = useRef<HTMLDivElement>(null);

  const [chipHost, setChipHost] = useState<HTMLElement | null>(null);
  const jump = useRef<{ section: number; offset: number } | null>(null);
  const restore = useRef(false);
  function sections() {
    return Array.from(
      rows.current?.parentElement?.parentElement?.querySelectorAll<HTMLElement>('[data-inspector-section]') ??
        []
    );
  }

  useLayoutEffect(() => {
    if (pane) {
      setChipHost(null);
      return;
    }
    const list = rows.current;
    const scroller = scrollContainer(list);
    const header = scroller?.closest('.lab-controls')?.querySelector<HTMLElement>('[data-inspector-header]');
    if (!list || !scroller || !header) return;
    const update = () => {
      const past =
        list.getClientRects().length > 0 &&
        list.getBoundingClientRect().bottom <= header.getBoundingClientRect().bottom;
      if (past) jump.current = null;
      setChipHost(past ? header : null);
    };
    const observer = new ResizeObserver(update);
    observer.observe(list);
    observer.observe(header);
    scroller.addEventListener('scroll', update);
    update();
    return () => {
      observer.disconnect();
      scroller.removeEventListener('scroll', update);
    };
  }, [pane]);

  function jumpToList() {
    const scroller = scrollContainer(rows.current);
    if (!scroller || !chipHost) return;
    const top = chipHost.getBoundingClientRect().bottom;
    const fields = sections();
    const section = fields.findIndex((field) => field.getBoundingClientRect().bottom > top);
    if (section >= 0) jump.current = { section, offset: fields[section].getBoundingClientRect().top - top };
    scroller.scrollTop = 0;
    rows.current?.querySelector<HTMLButtonElement>('[aria-expanded=true]')?.focus({ preventScroll: true });
  }

  useLayoutEffect(() => {
    if (!restore.current) return;
    restore.current = false;
    const saved = jump.current;
    jump.current = null;
    const scroller = scrollContainer(rows.current);
    const header = scroller?.closest('.lab-controls')?.querySelector('[data-inspector-header]');
    if (!saved || !scroller || !header) return;
    const field = sections()[saved.section];
    if (field)
      scroller.scrollTop +=
        field.getBoundingClientRect().top - header.getBoundingClientRect().bottom - saved.offset;
  });

  const drag = useRef<LayerDrag | null>(null);
  const frame = useRef(0);
  const bodyId = useId();
  const keys = recipe.layers.map((_, index) => layerKeys[index] ?? `layer-${index}`);
  const selectedIndex = selectedKey === null ? -1 : keys.indexOf(selectedKey);
  const shared = engineVersionAtLeast(engineVersion, '2.19.0');
  const overall = shared && selectedKey === OVERALL;
  const views = expandedLayers(recipe).map(editorLayer);
  const selected = overall
    ? editorLayer({ designs: recipe.designs as LayerDraft['designs'] })
    : views[selectedIndex];
  const title = overall ? 'Overall' : selected ? layerTitle(selected, selectedIndex) : '';

  useEffect(() => {
    function onExpand(event: Event) {
      const index = (event as CustomEvent<{ index?: number }>).detail?.index;
      if (index !== undefined) onSelectLayer(layerKeys[index] ?? `layer-${index}`);
    }
    window.addEventListener(LAB_EXPAND_LAYER_EVENT, onExpand);
    return () => window.removeEventListener(LAB_EXPAND_LAYER_EVENT, onExpand);
  }, [layerKeys, onSelectLayer]);

  useLayoutEffect(() => {
    if (!moved) return;
    rows.current?.children[moved.to]?.scrollIntoView({ block: 'nearest' });
    const timer = window.setTimeout(() => setMoved(null), 1800);
    return () => window.clearTimeout(timer);
  }, [moved]);

  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  function move(from: number, to: number) {
    const layer = recipe.layers[from];
    const key = keys[from];
    if (!layer || !key || from === to || to < 0 || to >= keys.length) return;
    setMoved({ key, to, message: `${layerTitle(layer, from)} moved to position ${to + 1}.` });
    onMove(from, to);
  }

  function destination({ from, y }: LayerDrag) {
    return Array.from(rows.current?.children ?? []).filter((element, index) => {
      if (index === from) return false;
      const rect = element.getBoundingClientRect();
      return y >= rect.top + rect.height / 2;
    }).length;
  }

  function updateDrag() {
    const active = drag.current;
    if (!active) return;
    const bounds = active.scroller?.getBoundingClientRect();
    if (bounds && active.scroller) {
      const top = Math.max(bounds.top, 0);
      const bottom = Math.min(bounds.bottom, window.innerHeight);
      if (active.y < top + 32) active.scroller.scrollTop -= 10;
      else if (active.y > bottom - 32) active.scroller.scrollTop += 10;
    }
    const to = destination(active);
    setDrop((current) =>
      current?.from === active.from && current.to === to ? current : { from: active.from, to }
    );
    frame.current = requestAnimationFrame(updateDrag);
  }

  function startDrag(index: number, event: PointerEvent<HTMLSpanElement>) {
    if (keys.length < 2 || !event.isPrimary || event.button !== 0 || drag.current) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = {
      from: index,
      pointer: event.pointerId,
      startY: event.clientY,
      y: event.clientY,
      scroller: scrollContainer(rows.current)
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
    if (apply && frame.current) move(active.from, destination({ ...active, y: event.clientY }));
    cancelAnimationFrame(frame.current);
    frame.current = 0;
    drag.current = null;
    setDrop(null);
  }

  const list = (
    <section className="flex min-w-0 flex-col gap-3" aria-label="Layers">
      {selected &&
        chipHost &&
        createPortal(
          <Button
            type="button"
            variant="outline"
            className="min-h-11 shrink-0 justify-start text-left"
            onClick={jumpToList}
            title={`Editing: ${title}`}
            aria-label={`Editing: ${title}. Jump to layers`}
          >
            <ArrowUp />
            <span className="min-w-0 truncate">Editing: {title}</span>
          </Button>,
          chipHost
        )}
      {shared && (
        <Button
          type="button"
          variant={overall && !pieceActive ? 'secondary' : 'outline'}
          className="min-h-11 justify-start"
          aria-pressed={overall && !pieceActive}
          onClick={() => onSelectLayer(overall && !pieceActive ? null : OVERALL)}
        >
          Overall
        </Button>
      )}
      <div
        ref={rows}
        className="flex flex-col gap-1.5"
        onPointerMove={trackDrag}
        onPointerUp={(event) => endDrag(event, true)}
        onPointerCancel={(event) => endDrag(event, false)}
        onLostPointerCapture={(event) => endDrag(event, false)}
      >
        {views.map((layer, index) => {
          const key = keys[index];
          return (
            <LayerRow
              key={key}
              layer={layer}
              index={index}
              count={recipe.layers.length}
              hidden={hidden[index] === true}
              expanded={!pieceActive && index === selectedIndex}
              bodyId={bodyId}
              dragging={drop?.from === index}
              dropSide={
                drop?.to === index && drop.from !== index ? (drop.from < index ? 'after' : 'before') : null
              }
              moved={moved?.key === key}
              onToggleExpanded={() => {
                restore.current = index !== selectedIndex;
                onSelectLayer(!pieceActive && index === selectedIndex ? null : key);
              }}
              onToggleHidden={() => onToggleHidden(index)}
              onDuplicate={() => onDuplicate(index)}
              onCopy={() => onCopyLayer(index)}
              onPaste={() => onPasteAt(index)}
              onMoveUp={() => move(index, index - 1)}
              onMoveDown={() => move(index, index + 1)}
              onDelete={() => onDelete(index)}
              onDragStart={(event) => startDrag(index, event)}
            />
          );
        })}
      </div>
      <Button
        type="button"
        variant="outline"
        className="min-h-11"
        disabled={recipe.layers.length >= MAX_LAYERS}
        onClick={onAdd}
      >
        <Plus />
        Add layer
      </Button>
      <div role="status" className="sr-only">
        {moved?.message}
      </div>
    </section>
  );
  return (
    <div className="flex min-w-0 flex-col gap-3">
      {pane ? createPortal(list, pane) : list}
      {selected ? (
        <section
          id={bodyId}
          key={keys[selectedIndex]}
          aria-label="Selected layer inspector"
          className="flex min-w-0 flex-col rounded-xl border bg-card/40"
        >
          <h2 className="wrap-anywhere px-3 py-2 font-medium text-sm">{title}</h2>
          <LayerFields
            recipe={shared ? recipe : undefined}
            views={views}
            layer={selected}
            index={selectedIndex}
            engineVersion={engineVersion}
            recipeName={recipeName}
            issues={issues}
            swatchHidden={swatchHidden[selectedIndex] ?? blankLayerSwatchHidden()}
            onSwatchHiddenChange={
              overall ? undefined : (field, hidden) => onSwatchHiddenChange(selectedIndex, field, hidden)
            }
            openSections={openSections}
            onSectionToggle={onSectionToggle}
            onChange={(next) => onLayerChange(selectedIndex, next)}
          />
        </section>
      ) : null}
    </div>
  );
}
