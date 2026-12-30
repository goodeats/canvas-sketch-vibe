import type { BatchRoll, TriageStatus } from '@shared/rolls/batches';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { RollViewerButton } from '@/features/rolls/components/roll-viewer';
export const widths = { compact: 160, medium: 240, large: 320 };
export type Density = keyof typeof widths;
export type Filter = TriageStatus | 'all';
export type Bulk = 'reject-unreviewed' | 'keep-starred-reject-rest';
export function DiffBadge({ roll, varied }: { roll: BatchRoll; varied: boolean }) {
  const changes = [...(roll.paramDiff ?? []), ...(varied ? [{ path: 'seed', value: roll.seed }] : [])];
  return (
    <div className="flex items-center gap-1 text-xs">
      <div className="min-w-0 flex-1">
        {changes.slice(0, 3).map(({ path, value }) => (
          <div key={path} className="truncate">
            {path.split('.').slice(-2).join('.')}{' '}
            {typeof value === 'object' ? JSON.stringify(value) : String(value)}
          </div>
        ))}
      </div>
      {changes.length > 3 && (
        <Popover>
          <PopoverTrigger asChild>
            <Button variant="secondary" className="min-h-11 px-1 text-xs">
              +{changes.length - 3} more
            </Button>
          </PopoverTrigger>
          <PopoverContent className="break-all text-xs">
            {changes.slice(3).map((c) => (
              <p key={c.path}>
                {c.path} {JSON.stringify(c.value)}
              </p>
            ))}
          </PopoverContent>
        </Popover>
      )}
    </div>
  );
}
export function Tile({
  roll,
  active,
  thumbnailSrc,
  width,
  varied,
  onSelect,
  onExpand
}: {
  roll: BatchRoll;
  active: boolean;
  thumbnailSrc?: string;
  width: number;
  varied: boolean;
  onSelect: () => void;
  onExpand?: (id: string) => void;
}) {
  return (
    <div className="min-w-0">
      <div className="relative">
        <button
          type="button"
          data-tile=""
          aria-label={`Select ${roll.seed}`}
          aria-pressed={active}
          onClick={onSelect}
          className="relative block aspect-square w-full rounded bg-muted aria-pressed:ring-2 aria-pressed:ring-ring aria-pressed:ring-offset-2 ring-offset-background"
        >
          <img
            loading="lazy"
            alt=""
            className="size-full rounded object-contain"
            src={thumbnailSrc ?? `/api/rolls/${roll.id}.thumb.webp?w=${width}`}
          />
          {roll.triageStatus !== 'unreviewed' && (
            <span className="absolute bottom-1 left-1 rounded bg-background px-1 text-xs">
              {roll.triageStatus}
            </span>
          )}
        </button>
        {onExpand ? (
          <RollViewerButton
            roll={roll}
            onOpen={onExpand}
            className="absolute right-1 bottom-1 bg-background/90"
          />
        ) : null}
      </div>
      <DiffBadge roll={roll} varied={varied} />
    </div>
  );
}
export function Toolbar({
  rolls,
  filter,
  density,
  onFilter,
  onDensity
}: {
  rolls: BatchRoll[];
  filter: Filter;
  density: Density;
  onFilter: (f: Filter) => void;
  onDensity: (d: Density) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1">
      {(['unreviewed', 'kept', 'rejected', 'all'] as const).map((f) => (
        <Button
          key={f}
          className="min-h-11 px-2 text-xs capitalize"
          variant={filter === f ? 'secondary' : 'ghost'}
          aria-pressed={filter === f}
          onClick={() => onFilter(f)}
        >
          {f} {rolls.filter((r) => f === 'all' || r.triageStatus === f).length}
        </Button>
      ))}
      <select
        aria-label="Density"
        className="h-11 rounded-lg border bg-background px-2 text-sm"
        value={density}
        onChange={(e) => onDensity(e.target.value as Density)}
      >
        <option value="compact">Compact</option>
        <option value="medium">Medium</option>
        <option value="large">Large</option>
      </select>
    </div>
  );
}
export function BulkBar({ onBulk }: { onBulk: (action: Bulk) => void }) {
  const [open, setOpen] = useState(false);
  function choose(action: Bulk) {
    setOpen(false);
    onBulk(action);
  }
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="outline" size="comfortable">
          Bulk actions
        </Button>
      </PopoverTrigger>
      <PopoverContent className="grid gap-1">
        <Button variant="ghost" size="comfortable" onClick={() => choose('reject-unreviewed')}>
          Reject remaining unreviewed
        </Button>
        <Button variant="ghost" size="comfortable" onClick={() => choose('keep-starred-reject-rest')}>
          Keep starred &amp; reject the rest
        </Button>
      </PopoverContent>
    </Popover>
  );
}
