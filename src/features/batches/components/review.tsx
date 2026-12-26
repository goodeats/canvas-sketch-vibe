import type { BatchRoll, TriageStatus } from '@shared/rolls/batches';
import { useHotkey } from '@tanstack/react-hotkeys';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Button } from '@/components/ui/button';
import { RollViewer } from '@/features/rolls/components/roll-viewer';
import { type Bulk, BulkBar, type Density, type Filter, Tile, Toolbar, widths } from './controls';

const storageKey = 'batch-density';
export function Review({ id, initial }: { id: string; initial: BatchRoll[] }) {
  const [rolls, setRolls] = useState(initial);
  const [filter, setFilter] = useState<Filter>('unreviewed');
  const [density, setDensity] = useState<Density>('compact');
  const [index, setIndex] = useState(0);
  const [viewing, setViewing] = useState<string | null>(null);
  const [peek, setPeek] = useState(false);
  const [help, setHelp] = useState(false);
  const [undo, setUndo] = useState<BatchRoll>();
  const [error, setError] = useState('');
  const [viewport, setViewport] = useState({ width: 0, height: 0 });
  const [top, setTop] = useState(0);
  const grid = useRef<HTMLDivElement>(null);
  // Serialize rapid decisions. One failed write rolls back its dependent decisions too.
  const generation = useRef(0);
  const queue = useRef(Promise.resolve());
  const navigate = useNavigate();
  useEffect(() => {
    const saved = localStorage.getItem(storageKey);
    if (saved === 'medium' || saved === 'large') setDensity(saved);
    const observer = new ResizeObserver(([entry]) =>
      setViewport({ width: entry.contentRect.width, height: entry.contentRect.height })
    );
    if (grid.current) observer.observe(grid.current);
    return () => observer.disconnect();
  }, []);
  const visible = rolls.filter((r) => filter === 'all' || filter === r.triageStatus);
  const position = Math.min(index, visible.length - 1);
  const current = visible[position];
  const varied = rolls.some((r) => r.seed !== rolls[0].seed);
  const width = widths[density];
  const columns =
    viewport.width < 550
      ? density === 'compact' && viewport.width >= 345
        ? 3
        : 2
      : Math.max(2, Math.min(10, Math.floor(viewport.width / (width * 0.76))));
  const height = Math.ceil((viewport.width - 12 * (columns - 1)) / columns) + 64;
  const first = Math.max(0, Math.min(Math.ceil(visible.length / columns) - 1, Math.floor(top / height) - 1));
  const end = Math.ceil((top + viewport.height) / height) + 1;
  function move(next: number, length = visible.length) {
    const target = Math.max(0, Math.min(next, length - 1));
    setIndex(target);
    const el = grid.current;
    if (!el) return;
    const y = Math.floor(target / columns) * height;
    if (y < el.scrollTop) el.scrollTop = y;
    else if (y + height > el.scrollTop + el.clientHeight) el.scrollTop = y + height - el.clientHeight;
  }
  function save(next: BatchRoll[], body: unknown) {
    setError('');
    setRolls(next);
    const version = generation.current;
    const previous = queue.current;
    const pending = previous.then(async () => {
      const response = await fetch(`/api/batches/${id}/triage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      if (!response.ok) throw Error((await response.json()).message);
    });
    queue.current = pending;
    pending.catch((e) => {
      if (version !== generation.current) return;
      generation.current++;
      setRolls(rolls);
      setIndex(Math.max(0, position));
      setUndo(undefined);
      setError(e.message);
      queue.current = Promise.resolve();
    });
  }
  function change(roll: BatchRoll) {
    save(
      rolls.map((r) => (r.id === roll.id ? roll : r)),
      { action: 'set', rollIds: [roll.id], status: roll.triageStatus, starred: roll.starred }
    );
  }
  function decide(status: TriageStatus) {
    if (!current) return;
    setUndo(current);
    change({ ...current, triageStatus: status, starred: status === 'kept' });
    move(position + Number(filter === 'all' || filter === status));
  }
  function restore() {
    if (!undo) return;
    change(undo);
    setUndo(undefined);
    if (filter === 'all' || filter === undo.triageStatus) {
      const before = rolls.slice(
        0,
        rolls.findIndex((r) => r.id === undo.id)
      );
      move(before.filter((r) => filter === 'all' || r.triageStatus === filter).length, visible.length + 1);
    }
  }
  function bulk(action: Bulk) {
    const remaining = action === 'reject-unreviewed';
    const count = rolls.filter((r) => (remaining ? r.triageStatus === 'unreviewed' : !r.starred)).length;
    if (
      !window.confirm(
        remaining
          ? `Reject ${count} unreviewed rolls?`
          : `Keep ${rolls.length - count} starred rolls and reject ${count} others?`
      )
    )
      return;
    setUndo(undefined);
    move(0);
    save(
      rolls.map((r) =>
        remaining && r.triageStatus !== 'unreviewed'
          ? r
          : { ...r, triageStatus: !remaining && r.starred ? 'kept' : 'rejected' }
      ),
      { action }
    );
  }
  const options = { ignoreInputs: true, preventDefault: true, enabled: viewing === null };
  useHotkey('K', () => decide('kept'), options);
  useHotkey('S', () => decide('kept'), options);
  useHotkey('X', () => decide('rejected'), options);
  useHotkey('R', () => decide('rejected'), options);
  useHotkey('U', restore, options);
  useHotkey('ArrowRight', () => move(position + 1), options);
  useHotkey('ArrowLeft', () => move(position - 1), options);
  useHotkey('ArrowDown', () => move(position + columns), options);
  useHotkey('ArrowUp', () => move(position - columns), options);
  useHotkey({ code: 'Slash', shift: true }, () => setHelp(!help), options);
  useHotkey(
    'Enter',
    (event) => {
      if (event.target instanceof Element && event.target.closest('a,button:not([data-tile])')) return;
      event.preventDefault();
      if (current) navigate(`/rolls/${current.id}`);
    },
    { ...options, preventDefault: false }
  );
  return (
    <div className="flex h-[calc(100dvh-8rem)] min-h-96 flex-col gap-2 px-3">
      <div className="flex flex-wrap items-center justify-between gap-1">
        <Toolbar
          rolls={rolls}
          filter={filter}
          density={density}
          onFilter={(f) => {
            setFilter(f);
            move(0);
          }}
          onDensity={(d) => {
            setDensity(d);
            localStorage.setItem(storageKey, d);
            move(0);
          }}
        />
        <BulkBar onBulk={bulk} />
      </div>
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      <div
        ref={grid}
        onScroll={(e) => setTop(e.currentTarget.scrollTop)}
        data-batch-grid=""
        className="min-h-0 flex-1 overflow-y-auto p-1"
      >
        {!visible.length && (
          <p className="py-10 text-center text-muted-foreground">No rolls in this filter.</p>
        )}
        <div style={{ height: Math.ceil(visible.length / columns) * height, paddingTop: first * height }}>
          <div
            className="grid gap-x-3"
            style={{ gridTemplateColumns: `repeat(${columns},minmax(0,1fr))`, gridAutoRows: height }}
          >
            {visible.slice(first * columns, end * columns).map((roll, i) => (
              <Tile
                key={roll.id}
                roll={roll}
                active={roll === current}
                varied={varied}
                width={width}
                onExpand={setViewing}
                onSelect={() => {
                  move(first * columns + i);
                  setPeek(true);
                }}
              />
            ))}
          </div>
        </div>
      </div>
      <RollViewer rolls={visible} openId={viewing} onOpenChange={setViewing} />
      {peek && current && (
        <div className="flex max-h-[32dvh] gap-3 overflow-auto border-t py-2 text-sm">
          <img
            loading="lazy"
            className="size-32 object-contain sm:size-64"
            alt="Selected variation"
            src={`/api/rolls/${current.id}.thumb.webp?w=480`}
          />
          <div className="min-w-0 flex-1 break-all">
            Seed {current.seed}
            {current.paramDiff?.map((c) => (
              <p key={c.path}>
                {c.path} {JSON.stringify(c.base)} → {JSON.stringify(c.value)}
              </p>
            ))}
            <Link className="inline-flex min-h-11 items-center underline" to={`/lab?rollId=${current.id}`}>
              Re-roll from this
            </Link>
            <div className="flex flex-wrap gap-1">
              <Button size="comfortable" onClick={() => decide('kept')}>
                Keep
              </Button>
              <Button size="comfortable" variant="outline" onClick={() => decide('rejected')}>
                Reject
              </Button>
            </div>
          </div>
          <Button variant="ghost" size="comfortable" onClick={() => setPeek(false)}>
            Close
          </Button>
        </div>
      )}
      <div className="flex items-center justify-between text-xs">
        <Button variant="ghost" className="hidden pointer-fine:inline-flex" onClick={() => setHelp(!help)}>
          K Keep · X Reject · ? Shortcuts
        </Button>
        {undo && (
          <div role="status" className="rounded-lg bg-secondary px-3">
            Review updated{' '}
            <Button variant="link" size="comfortable" onClick={restore}>
              Undo
            </Button>
          </div>
        )}
      </div>
      {help && (
        <p className="text-sm">
          K or S keep and star · X or R reject · Arrows move · Enter opens roll · U undo · ? hide shortcuts
        </p>
      )}
    </div>
  );
}
