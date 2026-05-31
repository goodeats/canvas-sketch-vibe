import { PlusIcon, XIcon } from 'lucide-react';
import { Controller, useFormContext } from 'react-hook-form';
import {
  COMPASS_DIRECTION_LIST,
  formatRotationEntry,
  type RotationEntry,
  type SketchDraft
} from '@shared/sketch';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

export function RotateEntriesEditor({
  compact = false,
  paramsPrefix = 'params'
}: {
  compact?: boolean;
  paramsPrefix?: 'params' | `layers.${number}.params`;
}) {
  const { control } = useFormContext<SketchDraft>();

  return (
    <Controller
      name={`${paramsPrefix}.rotations`}
      control={control}
      render={({ field }) => {
        const rotations = field.value ?? [];

        return (
        <div className={cn('flex w-full flex-col gap-2', compact ? 'pt-0.5' : undefined)}>
          <div className="flex flex-wrap gap-1">
            {rotations.map((entry, index) => (
              <RotationEntryChip
                key={`${index}-${formatRotationEntry(entry)}`}
                entry={entry}
                onChange={(next) => {
                  const nextRotations = [...rotations];
                  nextRotations[index] = next;
                  field.onChange(nextRotations);
                }}
                onRemove={() => {
                  field.onChange(rotations.filter((_, itemIndex) => itemIndex !== index));
                }}
                removable={rotations.length > 1}
              />
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1">
            {COMPASS_DIRECTION_LIST.map((direction) => (
              <Button
                key={direction}
                type="button"
                variant="outline"
                size="sm"
                className="h-7 min-w-7 px-1.5 font-mono text-[11px]"
                aria-label={`Add ${direction} rotation`}
                onClick={() => field.onChange([...rotations, direction])}
              >
                {direction}
              </Button>
            ))}
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-7 px-2 text-xs"
              onClick={() => field.onChange([...rotations, 0])}
            >
              <PlusIcon data-icon="inline-start" />
              Add °
            </Button>
          </div>
        </div>
        );
      }}
    />
  );
}

function RotationEntryChip({
  entry,
  onChange,
  onRemove,
  removable
}: {
  entry: RotationEntry;
  onChange: (entry: RotationEntry) => void;
  onRemove: () => void;
  removable: boolean;
}) {
  const isCompass = typeof entry === 'string';

  return (
    <div className="inline-flex h-7 items-center gap-0.5 rounded-md border border-border/70 bg-muted/40 pl-1.5 pr-0.5">
      {isCompass ? (
        <span className="font-mono text-[11px] font-medium">{entry}</span>
      ) : (
        <Input
          type="number"
          aria-label="Rotation degrees"
          className="h-6 w-12 border-0 bg-transparent px-1 text-[11px] shadow-none focus-visible:ring-0"
          step={1}
          value={entry}
          onChange={(event) => onChange(Number(event.target.value))}
        />
      )}
      {!isCompass ? <span className="pr-0.5 text-[10px] text-muted-foreground">°</span> : null}
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        className="size-5"
        aria-label={`Remove ${formatRotationEntry(entry)} rotation`}
        disabled={!removable}
        onClick={onRemove}
      >
        <XIcon className="size-3" />
      </Button>
    </div>
  );
}

/** @deprecated Use RotateEntriesEditor */
export function RotationsPanel() {
  return <RotateEntriesEditor />;
}
