import { Check, Copy, Dices } from 'lucide-react';
import { useId, useState } from 'react';

import { ControlGroup } from '@/components/ui/control-group';
import { ControlHelp } from '@/components/ui/control-help';
import { IconButton } from '@/components/ui/icon-button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  COPY_SEED_FEEDBACK_MS,
  COPY_SEED_TOOLTIP,
  NEW_SEED_TOOLTIP,
  SEED_COPIED_MESSAGE,
  SEED_HELP_TEXT,
  SEED_PREVIEW_NOTE
} from '@/lib/seed-copy';

export function LabSeedControl({
  seed,
  onSeed,
  onDice,
  pending = false,
  status,
  copied: copiedProp,
  onCopiedChange
}: {
  seed: string;
  onSeed: (seed: string) => void;
  onDice: () => void;
  pending?: boolean;
  /** Extra status text (e.g. Saving…). Copied feedback is handled internally unless controlled. */
  status?: string | null;
  /** Controlled copied state for Storybook. */
  copied?: boolean;
  onCopiedChange?: (copied: boolean) => void;
}) {
  const seedId = useId();
  const [copiedLocal, setCopiedLocal] = useState(false);
  const copied = copiedProp ?? copiedLocal;

  const setCopied = (next: boolean) => {
    onCopiedChange?.(next);
    if (copiedProp === undefined) setCopiedLocal(next);
  };

  const copySeed = () => {
    void navigator.clipboard.writeText(seed).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), COPY_SEED_FEEDBACK_MS);
    });
  };

  const statusText = pending ? 'Saving…' : copied ? SEED_COPIED_MESSAGE : (status ?? '');

  return (
    <div className="flex min-w-0 flex-col gap-2" data-lab-path="seed">
      <div className="flex min-w-0 items-center gap-1.5">
        <div className="flex shrink-0 items-center">
          <Label htmlFor={seedId} className="pr-0.5">
            Seed
          </Label>
          <ControlHelp text={SEED_HELP_TEXT} label="About seed" />
        </div>
        <ControlGroup className="min-w-0 flex-1" aria-label="Seed value">
          <Input
            id={seedId}
            density="touch"
            autoComplete="off"
            spellCheck={false}
            className="min-w-0 flex-1 font-mono tabular-nums"
            value={seed}
            onChange={(event) => onSeed(event.target.value)}
          />
          <IconButton
            variant="outline"
            className="lab-inspector-action shrink-0"
            label="New seed"
            tooltip={NEW_SEED_TOOLTIP}
            onClick={onDice}
          >
            <Dices aria-hidden="true" />
            <span className="lab-inspector-action-label">New seed</span>
          </IconButton>
          <IconButton
            variant="outline"
            className="lab-inspector-action shrink-0"
            label={copied ? 'Seed copied' : 'Copy seed'}
            tooltip={COPY_SEED_TOOLTIP}
            onClick={copySeed}
          >
            {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
            <span className="lab-inspector-action-label">{copied ? 'Copied' : 'Copy seed'}</span>
          </IconButton>
        </ControlGroup>
      </div>
      <p
        role="status"
        aria-live="polite"
        aria-atomic="true"
        className="text-muted-foreground text-sm empty:sr-only"
      >
        {statusText}
      </p>
      <p className="text-muted-foreground text-sm">{SEED_PREVIEW_NOTE}</p>
    </div>
  );
}
