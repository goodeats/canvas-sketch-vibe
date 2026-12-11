import { Search } from 'lucide-react';
import { type KeyboardEvent, useId, useMemo, useState } from 'react';
import { APP_PANELS_OPEN_DETAILS_EVENT } from '@/components/layout/app-panels';
import { cn } from '@/lib/utils';
import { type FocusTarget, matchFocusTargets } from './lab-focus-targets';

/**
 * One type-to-focus input for Lab. It only finds existing controls; it never
 * changes the recipe. PAT-111 will reuse the same suggestions for longer chat
 * text, so the props stay small.
 */
export function LabComposer({
  layerCount,
  onFocusTarget
}: {
  layerCount: number;
  onFocusTarget: (target: FocusTarget) => void;
}) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const [focused, setFocused] = useState(false);
  const listId = useId();
  const targets = useMemo(() => matchFocusTargets(query, layerCount), [query, layerCount]);
  const hasQuery = query.trim().length > 0;
  const open = focused && hasQuery && targets.length > 0;
  const noMatch = focused && hasQuery && targets.length === 0;
  const active = Math.min(activeIndex, Math.max(targets.length - 1, 0));

  function optionId(index: number) {
    return `${listId}-option-${index}`;
  }

  function reset() {
    setQuery('');
    setActiveIndex(0);
  }

  function choose(target: FocusTarget | undefined) {
    if (!target) return;
    reset();
    // The controls may live in the closed Details sheet on a phone or in the
    // closed docked panel on desktop.
    window.dispatchEvent(new Event(APP_PANELS_OPEN_DETAILS_EVENT));
    requestAnimationFrame(() => onFocusTarget(target));
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown') {
      if (!open) return;
      event.preventDefault();
      setActiveIndex((index) => (index + 1) % targets.length);
      return;
    }
    if (event.key === 'ArrowUp') {
      if (!open) return;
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
      if (!query) return;
      event.preventDefault();
      reset();
    }
  }

  return (
    <div className="lab-composer relative shrink-0 border-t bg-background/95 px-2 pt-2 backdrop-blur">
      <div className="relative min-w-0">
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
        />
        <input
          type="text"
          role="combobox"
          aria-label="Find a control"
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={listId}
          aria-activedescendant={open ? optionId(active) : undefined}
          autoComplete="off"
          spellCheck={false}
          placeholder="Find a control — try palette or layer 2 fill"
          className="h-11 min-h-11 w-full rounded-lg border border-input bg-background py-2 pr-3 pl-9 text-base text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setActiveIndex(0);
          }}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onKeyDown={onKeyDown}
        />
        <div
          id={listId}
          role="listbox"
          aria-label="Matching controls"
          hidden={!open}
          className="absolute inset-x-0 bottom-full z-20 mb-1 max-h-56 overflow-y-auto rounded-lg border bg-popover p-1 text-popover-foreground shadow-lg"
        >
          {open
            ? targets.map((target, index) => (
                <button
                  key={target.key}
                  id={optionId(index)}
                  type="button"
                  role="option"
                  tabIndex={-1}
                  aria-selected={index === active}
                  className={cn(
                    'flex min-h-11 w-full cursor-pointer items-center rounded-md px-3 text-left text-sm',
                    index === active ? 'bg-accent text-accent-foreground' : 'text-foreground'
                  )}
                  onPointerDown={(event) => {
                    event.preventDefault();
                    choose(target);
                  }}
                >
                  {target.label}
                </button>
              ))
            : null}
        </div>
      </div>
      {noMatch ? (
        <p role="status" className="px-1 pt-1 text-muted-foreground text-sm">
          No control matches
        </p>
      ) : null}
    </div>
  );
}
