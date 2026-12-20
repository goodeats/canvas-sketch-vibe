import { CircleHelp } from 'lucide-react';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { ControlTooltip } from '@/components/ui/icon-button';
import { Popover, PopoverContent, PopoverDescription, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';

/**
 * Subtle help affordance: desktop hover shows a tooltip; click/tap opens a popover
 * with the same plain-English explanation (works on phone where hover is unavailable).
 */
export function ControlHelp({
  text,
  label = 'About this control',
  className,
  open: openProp,
  onOpenChange
}: {
  text: string;
  label?: string;
  className?: string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const [openLocal, setOpenLocal] = useState(false);
  const open = openProp ?? openLocal;

  const setOpen = (next: boolean) => {
    onOpenChange?.(next);
    if (openProp === undefined) setOpenLocal(next);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <ControlTooltip label={text}>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            className={cn(
              'min-h-11 min-w-11 shrink-0 text-muted-foreground hover:text-foreground',
              className
            )}
            aria-label={label}
            aria-expanded={open}
            aria-haspopup="dialog"
          >
            <CircleHelp aria-hidden="true" />
          </Button>
        </PopoverTrigger>
      </ControlTooltip>
      <PopoverContent align="start" side="bottom" className="w-64 p-3" aria-label={label}>
        <PopoverDescription className="text-sm leading-5 text-popover-foreground">{text}</PopoverDescription>
      </PopoverContent>
    </Popover>
  );
}
