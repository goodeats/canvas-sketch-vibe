import type { RollFeedItem } from '@shared/rolls/feed';
import type { RollThread as RollThreadData, RollThreadNode } from '@shared/rolls/thread';
import { ChevronDownIcon } from 'lucide-react';
import { type KeyboardEvent, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';

const EXPAND_DEPTH = 3;
const INDENT_CAP = 4;
const INDENT_PX = 12;

export function emptyThread(
  roll: Pick<
    RollFeedItem,
    'id' | 'recipe' | 'revision' | 'seed' | 'engineVersion' | 'parentRollId' | 'createdAt'
  >
): RollThreadData {
  return {
    rootId: roll.id,
    ancestors: [],
    roll: {
      id: roll.id,
      recipe: roll.recipe,
      revision: roll.revision,
      seed: roll.seed,
      engineVersion: roll.engineVersion,
      parentRollId: roll.parentRollId,
      createdAt: roll.createdAt,
      summary: null,
      children: []
    },
    children: []
  };
}

export function RerollButton({
  engineVersion,
  currentEngine,
  disabled,
  onReroll
}: {
  engineVersion: string;
  currentEngine: string;
  disabled?: boolean;
  onReroll: (engine: 'same' | 'current') => void;
}) {
  const latest = engineVersion !== currentEngine;
  return (
    <div className="flex shrink-0">
      <Button
        type="button"
        className={cn('min-h-11', latest && 'rounded-r-none')}
        disabled={disabled}
        onClick={() => onReroll('same')}
      >
        Re-roll
      </Button>
      {latest ? (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="default"
              className="size-11 rounded-l-none border-l border-primary-foreground/20 px-0"
              aria-label={`Re-roll options for engine ${engineVersion}`}
              disabled={disabled}
            >
              <ChevronDownIcon />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem className="min-h-11" onSelect={() => onReroll('current')}>
              Use latest engine ({currentEngine})
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      ) : null}
    </div>
  );
}

export function RollThread({
  thread,
  currentEngine,
  pending = false,
  onReroll
}: {
  thread: RollThreadData;
  currentEngine: string;
  pending?: boolean;
  onReroll: (rollId: string, engine: 'same' | 'current') => void;
}) {
  const [params] = useSearchParams();
  const search = params.toString();
  const href = (id: string) => (search ? `/rolls/${id}?${search}` : `/rolls/${id}`);
  const empty = thread.ancestors.length === 0 && thread.children.length === 0;
  const branches = thread.ancestors.filter((node) => node.children.length > 0);

  return (
    <section aria-label="Thread" data-thread-panel className="min-w-0">
      <h2 className="text-sm font-medium">Thread</h2>
      {empty ? (
        <div className="mt-3 flex flex-col items-start gap-3">
          <p className="text-muted-foreground text-[13px]">
            No replies yet. Re-roll to start a thread from this roll.
          </p>
          <RerollButton
            engineVersion={thread.roll.engineVersion}
            currentEngine={currentEngine}
            disabled={pending}
            onReroll={(engine) => onReroll(thread.roll.id, engine)}
          />
        </div>
      ) : (
        <div className="mt-3 flex min-w-0 flex-col gap-3">
          {thread.ancestors.length > 0 ? (
            <nav aria-label="Ancestor trail">
              <ol className="flex min-w-0 flex-wrap gap-x-3">
                {thread.ancestors.map((node) => (
                  <li key={node.id} className="min-w-0">
                    <Link
                      to={href(node.id)}
                      className="inline-flex min-h-11 max-w-full items-center font-mono text-xs break-all tabular-nums underline-offset-4 hover:underline"
                    >
                      {node.seed}
                    </Link>
                  </li>
                ))}
              </ol>
            </nav>
          ) : null}
          {branches.length > 0 ? (
            <OtherBranches
              branches={branches}
              href={href}
              currentEngine={currentEngine}
              pending={pending}
              onReroll={onReroll}
            />
          ) : null}
          <ThreadNodes
            nodes={[{ ...thread.roll, children: thread.children }]}
            depth={0}
            focusedId={thread.roll.id}
            href={href}
            currentEngine={currentEngine}
            pending={pending}
            onReroll={onReroll}
          />
        </div>
      )}
    </section>
  );
}

function OtherBranches({
  branches,
  href,
  currentEngine,
  pending,
  onReroll
}: {
  branches: RollThreadNode[];
  href: (id: string) => string;
  currentEngine: string;
  pending: boolean;
  onReroll: (rollId: string, engine: 'same' | 'current') => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="min-w-0">
      <button
        type="button"
        className="inline-flex min-h-11 items-center text-sm"
        aria-expanded={open}
        data-thread-toggle=""
        onClick={() => setOpen((value) => !value)}
      >
        Other branches
      </button>
      {open ? (
        <div className="flex flex-col gap-2">
          {branches.map((node) => (
            <ThreadNodes
              key={node.id}
              nodes={node.children}
              depth={0}
              focusedId=""
              href={href}
              currentEngine={currentEngine}
              pending={pending}
              onReroll={onReroll}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}

function ThreadNodes({
  nodes,
  depth,
  focusedId,
  href,
  currentEngine,
  pending,
  onReroll
}: {
  nodes: RollThreadNode[];
  depth: number;
  focusedId: string;
  href: (id: string) => string;
  currentEngine: string;
  pending: boolean;
  onReroll: (rollId: string, engine: 'same' | 'current') => void;
}) {
  if (nodes.length === 0) return null;
  return (
    <ul className="flex min-w-0 flex-col gap-1">
      {nodes.map((node) => (
        <ThreadNode
          key={node.id}
          node={node}
          depth={depth}
          focusedId={focusedId}
          href={href}
          currentEngine={currentEngine}
          pending={pending}
          onReroll={onReroll}
        />
      ))}
    </ul>
  );
}

function ThreadNode({
  node,
  depth,
  focusedId,
  href,
  currentEngine,
  pending,
  onReroll
}: {
  node: RollThreadNode;
  depth: number;
  focusedId: string;
  href: (id: string) => string;
  currentEngine: string;
  pending: boolean;
  onReroll: (rollId: string, engine: 'same' | 'current') => void;
}) {
  const [forced, setForced] = useState<boolean | null>(null);
  const hasChildren = node.children.length > 0;
  const capped = depth >= INDENT_CAP;
  const open = (forced ?? depth < EXPAND_DEPTH) && !capped;
  const focused = node.id === focusedId;

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      setForced(!open);
      return;
    }
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      if (!open) setForced(true);
      else moveToggle(event.currentTarget, 1);
      return;
    }
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      if (open) setForced(false);
      else moveToggle(event.currentTarget, -1);
      return;
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      moveToggle(event.currentTarget, 1);
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      moveToggle(event.currentTarget, -1);
    }
  }

  return (
    <li
      className="min-w-0"
      style={{ paddingLeft: Math.min(depth, INDENT_CAP) * INDENT_PX }}
      data-seed={node.seed}
    >
      <div className={cn('flex min-w-0 flex-wrap items-center gap-1', focused && 'bg-muted/60 rounded-md')}>
        {hasChildren && !capped ? (
          <button
            type="button"
            className="inline-flex size-11 shrink-0 items-center justify-center rounded-md"
            aria-expanded={open}
            aria-label={open ? `Collapse replies to ${node.seed}` : `Expand replies to ${node.seed}`}
            data-thread-toggle=""
            onClick={() => setForced(!open)}
            onKeyDown={onKeyDown}
          >
            <ChevronDownIcon
              className={cn('size-4 transition-transform', open ? 'rotate-0' : '-rotate-90')}
            />
          </button>
        ) : null}
        <Link
          to={href(node.id)}
          aria-current={focused ? 'page' : undefined}
          className="inline-flex min-h-11 min-w-0 items-center font-mono text-xs break-all tabular-nums underline-offset-4 hover:underline"
        >
          {node.seed}
        </Link>
        <RerollButton
          engineVersion={node.engineVersion}
          currentEngine={currentEngine}
          disabled={pending}
          onReroll={(engine) => onReroll(node.id, engine)}
        />
      </div>
      {node.summary ? <p className="text-muted-foreground text-xs">{node.summary}</p> : null}
      {hasChildren && capped ? (
        <Link
          to={href(node.id)}
          className="inline-flex min-h-11 items-center text-sm underline-offset-4 hover:underline"
        >
          Continue thread
        </Link>
      ) : null}
      {open && hasChildren ? (
        <ThreadNodes
          nodes={node.children}
          depth={depth + 1}
          focusedId={focusedId}
          href={href}
          currentEngine={currentEngine}
          pending={pending}
          onReroll={onReroll}
        />
      ) : null}
    </li>
  );
}

function moveToggle(current: HTMLButtonElement, delta: number) {
  const panel = current.closest('[data-thread-panel]');
  if (!panel) return;
  const toggles = [...panel.querySelectorAll<HTMLButtonElement>('[data-thread-toggle]')].filter(
    (button) => button.getClientRects().length > 0
  );
  const index = toggles.indexOf(current);
  toggles[index + delta]?.focus();
}
