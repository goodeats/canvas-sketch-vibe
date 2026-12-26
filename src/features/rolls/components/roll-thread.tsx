import type { RollFeedItem } from '@shared/rolls/feed';
import type { RollThread as RollThreadData, RollThreadNode } from '@shared/rolls/thread';
import { ChevronDownIcon } from 'lucide-react';
import { createContext, type KeyboardEvent, useContext, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu';
import { REROLL_TOOLTIP } from '@/lib/seed-copy';
import { cn } from '@/lib/utils';
import { RollViewer, RollViewerButton } from './roll-viewer';

const ExpandThreadRoll = createContext<(id: string) => void>(() => {});

function threadRolls(thread: RollThreadData) {
  const rolls = new Map<string, RollThreadNode>();
  function add(node: RollThreadNode) {
    if (!rolls.has(node.id)) rolls.set(node.id, node);
    node.children.forEach(add);
  }
  thread.ancestors.forEach(add);
  add(thread.roll);
  thread.children.forEach(add);
  return [...rolls.values()];
}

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
        title={REROLL_TOOLTIP}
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
  thumbnailSrc,
  onReroll
}: {
  thread: RollThreadData;
  currentEngine: string;
  pending?: boolean;
  /** Optional per-roll image override, e.g. a data URI in Storybook. Defaults to the roll PNG. */
  thumbnailSrc?: (rollId: string) => string | undefined;
  onReroll: (rollId: string, engine: 'same' | 'current') => void;
}) {
  const [params] = useSearchParams();
  const [viewing, setViewing] = useState<string | null>(null);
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
        <ExpandThreadRoll.Provider value={setViewing}>
          <div className="mt-3 flex min-w-0 flex-col gap-3">
            {thread.ancestors.length > 0 ? (
              <nav aria-label="Ancestor trail">
                <ol className="flex min-w-0 flex-wrap gap-2">
                  {thread.ancestors.map((node) => (
                    <li key={node.id} className="min-w-0">
                      <ThreadPreview node={node} href={href(node.id)} thumbnailSrc={thumbnailSrc} size="sm" />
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
                thumbnailSrc={thumbnailSrc}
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
              thumbnailSrc={thumbnailSrc}
              onReroll={onReroll}
            />
          </div>
        </ExpandThreadRoll.Provider>
      )}
      <RollViewer
        rolls={
          viewing ? threadRolls(thread).map((roll) => ({ ...roll, artSrc: thumbnailSrc?.(roll.id) })) : []
        }
        openId={viewing}
        onOpenChange={setViewing}
      />
    </section>
  );
}

function OtherBranches({
  branches,
  href,
  currentEngine,
  pending,
  thumbnailSrc,
  onReroll
}: {
  branches: RollThreadNode[];
  href: (id: string) => string;
  currentEngine: string;
  pending: boolean;
  thumbnailSrc?: (rollId: string) => string | undefined;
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
              thumbnailSrc={thumbnailSrc}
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
  thumbnailSrc,
  onReroll
}: {
  nodes: RollThreadNode[];
  depth: number;
  focusedId: string;
  href: (id: string) => string;
  currentEngine: string;
  pending: boolean;
  thumbnailSrc?: (rollId: string) => string | undefined;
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
          thumbnailSrc={thumbnailSrc}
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
  thumbnailSrc,
  onReroll
}: {
  node: RollThreadNode;
  depth: number;
  focusedId: string;
  href: (id: string) => string;
  currentEngine: string;
  pending: boolean;
  thumbnailSrc?: (rollId: string) => string | undefined;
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
        <ThreadPreview
          node={node}
          href={href(node.id)}
          current={focused}
          thumbnailSrc={thumbnailSrc}
          showSummary
        />
        <RerollButton
          engineVersion={node.engineVersion}
          currentEngine={currentEngine}
          disabled={pending}
          onReroll={(engine) => onReroll(node.id, engine)}
        />
      </div>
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
          thumbnailSrc={thumbnailSrc}
          onReroll={onReroll}
        />
      ) : null}
    </li>
  );
}

/** A roll's art as the primary preview, with its seed kept as a small caption. */
function ThreadPreview({
  node,
  href,
  current = false,
  thumbnailSrc,
  size = 'md',
  showSummary = false
}: {
  node: RollThreadNode;
  href: string;
  current?: boolean;
  thumbnailSrc?: (rollId: string) => string | undefined;
  size?: 'sm' | 'md';
  showSummary?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const onExpand = useContext(ExpandThreadRoll);
  const box = size === 'sm' ? 'size-12' : 'size-16';
  const caption = size === 'sm' ? 'max-w-12' : 'max-w-20';
  return (
    <div className="flex min-w-0 flex-col items-start gap-1">
      <div className="flex min-w-0 items-start gap-1">
        <Link
          to={href}
          aria-current={current ? 'page' : undefined}
          className="group inline-flex min-h-11 min-w-0 flex-col items-start gap-1 underline-offset-4"
        >
          <span
            className={cn(
              'block shrink-0 overflow-hidden rounded-[4px] bg-mat ring-1 ring-mat-ring ring-inset',
              box
            )}
          >
            {failed ? (
              <span aria-hidden="true" className="block size-full bg-muted" />
            ) : (
              <img
                data-thread-thumb=""
                src={thumbnailSrc?.(node.id) ?? `/api/rolls/${node.id}.png`}
                alt=""
                width={64}
                height={64}
                className="size-full object-cover motion-safe:transition-transform motion-safe:group-hover:scale-[1.03] motion-safe:group-focus-within:scale-[1.03]"
                style={{ transitionDuration: 'var(--dur-fast)' }}
                onError={() => setFailed(true)}
              />
            )}
          </span>
          <span
            title={node.seed}
            className={cn(
              'truncate font-mono text-[11px] text-muted-foreground tabular-nums group-hover:text-foreground group-hover:underline',
              caption
            )}
          >
            {node.seed}
          </span>
        </Link>
        <RollViewerButton roll={node} onOpen={onExpand} className="bg-background/90" />
      </div>
      {showSummary && node.summary ? (
        <p className="max-w-32 text-[11px] text-muted-foreground">{node.summary}</p>
      ) : null}
    </div>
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
