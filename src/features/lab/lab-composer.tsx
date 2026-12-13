import { Search } from 'lucide-react';
import { type KeyboardEvent as ReactKeyboardEvent, useEffect, useId, useMemo, useRef, useState } from 'react';
import { APP_PANELS_OPEN_DETAILS_EVENT } from '@/components/layout/app-panels';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { IconButton } from '@/components/ui/icon-button';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { useIsMobile } from '@/hooks/use-mobile';
import { cn } from '@/lib/utils';
import {
  emptyFocusSuggestions,
  type FocusTarget,
  type FocusTargetGroup,
  focusTargetDisplay,
  matchFocusTargets,
  PALETTE_TARGET_LIMIT,
  withFocusHints
} from './lab-focus-targets';

const GROUP_ORDER: FocusTargetGroup[] = [
  'Recent',
  'Selected layer',
  'Design',
  'Layers',
  'Canvas',
  'Engine',
  'Actions'
];

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

function sortByGroup(targets: FocusTarget[]): FocusTarget[] {
  return [...targets].sort((left, right) => {
    const leftGroup = left.group ? GROUP_ORDER.indexOf(left.group) : GROUP_ORDER.length;
    const rightGroup = right.group ? GROUP_ORDER.indexOf(right.group) : GROUP_ORDER.length;
    if (leftGroup !== rightGroup) return leftGroup - rightGroup;
    return 0;
  });
}

function displayTitle(target: FocusTarget): string {
  const { title } = focusTargetDisplay(target);
  if (target.group === 'Selected layer' || target.group === 'Design') {
    const field = /^Layer \d+ (.+)$/i.exec(title);
    if (field) {
      return field[1].replace(/\b\w/g, (char) => char.toUpperCase());
    }
  }
  return title;
}

/**
 * Lab find-a-control command palette (PAT-263). Opens as a centered dialog on
 * desktop and a bottom sheet on phone. Selection scopes bare words; empty query
 * shows recents and grouped suggestions. PAT-111 can reuse the same matching.
 */
export function LabComposer({
  open,
  onOpenChange,
  layerCount,
  selectedLayerIndex = 0,
  recipe,
  seed,
  engineVersion,
  onFocusTarget
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  layerCount: number;
  selectedLayerIndex?: number;
  recipe?: unknown;
  seed?: string;
  engineVersion?: string;
  onFocusTarget: (target: FocusTarget) => void;
}) {
  const isMobile = useIsMobile();
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const [recents, setRecents] = useState<FocusTarget[]>([]);
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const hasQuery = query.trim().length > 0;

  const targets = useMemo(() => {
    const hintContext = { recipe, seed, engineVersion };
    if (!hasQuery) {
      return withFocusHints(
        sortByGroup(
          emptyFocusSuggestions(layerCount, {
            selectedLayerIndex,
            recents
          })
        ),
        hintContext
      );
    }
    return withFocusHints(
      matchFocusTargets(query, layerCount, {
        selectedLayerIndex,
        limit: PALETTE_TARGET_LIMIT
      }),
      hintContext
    );
  }, [engineVersion, hasQuery, layerCount, query, recipe, recents, seed, selectedLayerIndex]);

  const listOpen = open && targets.length > 0;
  const noMatch = open && hasQuery && targets.length === 0;
  const active = Math.min(activeIndex, Math.max(targets.length - 1, 0));

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setActiveIndex(0);
    const id = window.requestAnimationFrame(() => inputRef.current?.focus());
    return () => window.cancelAnimationFrame(id);
  }, [open]);

  function optionId(index: number) {
    return `${listId}-option-${index}`;
  }

  function remember(target: FocusTarget) {
    setRecents((previous) => {
      const next = [toTarget(target), ...previous.filter((entry) => entry.key !== target.key)];
      return next.slice(0, 5);
    });
  }

  function choose(target: FocusTarget | undefined) {
    if (!target) return;
    remember(target);
    onOpenChange(false);
    setQuery('');
    setActiveIndex(0);
    // The controls may live in the closed Details sheet on a phone or in the
    // closed docked panel on desktop.
    window.dispatchEvent(new Event(APP_PANELS_OPEN_DETAILS_EVENT));
    requestAnimationFrame(() => onFocusTarget(target));
  }

  function onKeyDown(event: ReactKeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown') {
      if (!listOpen) return;
      event.preventDefault();
      setActiveIndex((index) => (index + 1) % targets.length);
      return;
    }
    if (event.key === 'ArrowUp') {
      if (!listOpen) return;
      event.preventDefault();
      setActiveIndex((index) => (index - 1 + targets.length) % targets.length);
      return;
    }
    if (event.key === 'Enter') {
      if (!targets.length) return;
      event.preventDefault();
      choose(targets[active] ?? targets[0]);
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      if (query) {
        setQuery('');
        setActiveIndex(0);
        return;
      }
      onOpenChange(false);
    }
  }

  const body = (
    <div className="flex min-h-0 flex-col gap-2" data-lab-composer-palette="">
      <div className="relative min-w-0">
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
        />
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-label="Find a control"
          aria-autocomplete="list"
          aria-expanded={listOpen}
          aria-controls={listId}
          aria-activedescendant={listOpen ? optionId(active) : undefined}
          autoComplete="off"
          spellCheck={false}
          placeholder="Search controls — fill, palette, layer 2…"
          className="h-11 min-h-11 w-full rounded-lg border border-hairline bg-surface-raised py-2 pr-3 pl-9 text-base text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setActiveIndex(0);
          }}
          onKeyDown={onKeyDown}
        />
      </div>
      <div
        id={listId}
        role="listbox"
        aria-label={hasQuery ? 'Matching controls' : 'Suggested controls'}
        hidden={!listOpen}
        className="max-h-[min(24rem,50dvh)] min-h-0 overflow-y-auto rounded-lg border border-hairline bg-popover p-1 text-popover-foreground"
      >
        {listOpen
          ? targets.map((target, index) => {
              const previous = targets[index - 1];
              const showGroup = Boolean(target.group) && target.group !== previous?.group;
              const { hint } = focusTargetDisplay(target);
              const title = displayTitle(target);
              return (
                <div key={target.key}>
                  {showGroup ? (
                    <div
                      role="presentation"
                      className="sticky top-0 z-10 bg-popover px-3 pt-2 pb-1 font-medium text-muted-foreground text-xs uppercase tracking-wide"
                    >
                      {target.group}
                    </div>
                  ) : null}
                  <button
                    id={optionId(index)}
                    type="button"
                    role="option"
                    tabIndex={-1}
                    aria-selected={index === active}
                    className={cn(
                      'flex min-h-11 w-full cursor-pointer items-center justify-between gap-3 rounded-md px-3 text-left text-sm',
                      index === active ? 'bg-accent text-accent-foreground' : 'text-foreground'
                    )}
                    onPointerDown={(event) => {
                      event.preventDefault();
                      choose(target);
                    }}
                  >
                    <span className="min-w-0 truncate font-medium">{title}</span>
                    {hint ? (
                      <span className="shrink-0 truncate text-muted-foreground text-xs">{hint}</span>
                    ) : null}
                  </button>
                </div>
              );
            })
          : null}
      </div>
      {noMatch ? (
        <p role="status" className="px-1 text-muted-foreground text-sm">
          No control matches
        </p>
      ) : null}
      {!hasQuery && listOpen ? (
        <p className="px-1 text-muted-foreground text-xs">
          Tip: bare words jump the selected layer first. Use{' '}
          <kbd className="rounded border border-hairline bg-surface-sunken px-1 font-mono">layer 2</kbd> for
          another.
        </p>
      ) : null}
    </div>
  );

  if (isMobile) {
    return (
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent
          side="bottom"
          showCloseButton={false}
          className="gap-0 rounded-t-2xl border-hairline p-4 pb-[max(1rem,env(safe-area-inset-bottom,0px))]"
        >
          <SheetHeader className="sr-only">
            <SheetTitle>Find a control</SheetTitle>
            <SheetDescription>Search Lab controls and jump to a field.</SheetDescription>
          </SheetHeader>
          {body}
        </SheetContent>
      </Sheet>
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="top-[min(20vh,8rem)] w-full max-w-lg translate-y-0 gap-3 border-hairline p-4 sm:max-w-lg"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          inputRef.current?.focus();
        }}
      >
        <DialogHeader className="sr-only">
          <DialogTitle>Find a control</DialogTitle>
          <DialogDescription>Search Lab controls and jump to a field.</DialogDescription>
        </DialogHeader>
        {body}
      </DialogContent>
    </Dialog>
  );
}

function toTarget(target: FocusTarget): FocusTarget {
  return {
    key: target.key,
    label: target.label,
    ...(target.path === undefined ? {} : { path: target.path }),
    ...(target.anchor === undefined ? {} : { anchor: target.anchor }),
    ...(target.fallbackPath === undefined ? {} : { fallbackPath: target.fallbackPath }),
    ...(target.group === undefined ? {} : { group: target.group }),
    ...(target.hint === undefined ? {} : { hint: target.hint })
  };
}

/** Header search trigger (≥44px). Opens the Lab command palette. */
export function LabComposerTrigger({ onOpen, className }: { onOpen: () => void; className?: string }) {
  return (
    <IconButton
      type="button"
      variant="outline"
      className={cn('min-h-11 min-w-11 shrink-0', className)}
      label="Find a control"
      tooltip="Find a control"
      shortcut="⌘K"
      data-lab-composer-trigger=""
      onClick={onOpen}
    >
      <Search />
    </IconButton>
  );
}

/** Global shortcuts for the Lab palette. Preserves Cmd/Ctrl-S for export. */
export function useLabComposerShortcut({
  enabled,
  open,
  onOpen
}: {
  enabled: boolean;
  open: boolean;
  onOpen: () => void;
}) {
  useEffect(() => {
    if (!enabled) return;
    function onKeyDown(event: KeyboardEvent) {
      if (open) return;
      const key = event.key;
      const meta = event.metaKey || event.ctrlKey;

      if (meta && key.toLowerCase() === 'k' && !event.altKey && !event.shiftKey) {
        event.preventDefault();
        onOpen();
        return;
      }

      if (key === '/' && !meta && !event.altKey && !event.ctrlKey && !event.shiftKey) {
        if (isEditableTarget(event.target)) return;
        event.preventDefault();
        onOpen();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [enabled, onOpen, open]);
}
