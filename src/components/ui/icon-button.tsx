import type { ComponentProps, ReactElement } from 'react';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';

export function ControlTooltip({
  label,
  shortcut,
  side = 'bottom',
  children
}: {
  label: string;
  shortcut?: string;
  side?: ComponentProps<typeof TooltipContent>['side'];
  children: ReactElement;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent side={side} sideOffset={6}>
        {label}
        {shortcut ? (
          <kbd data-slot="kbd" className="bg-background/20 px-1 font-mono">
            {shortcut}
          </kbd>
        ) : null}
      </TooltipContent>
    </Tooltip>
  );
}

type IconButtonProps = Omit<ComponentProps<typeof Button>, 'aria-label' | 'title'> & {
  label: string;
  tooltip?: string;
  shortcut?: string;
  tooltipSide?: ComponentProps<typeof TooltipContent>['side'];
};

export function IconButton({
  label,
  tooltip = label,
  shortcut,
  tooltipSide,
  className,
  children,
  ...props
}: IconButtonProps) {
  return (
    <ControlTooltip label={tooltip} shortcut={shortcut} side={tooltipSide}>
      <Button
        type="button"
        variant="ghost"
        className={cn('min-h-11 min-w-11', className)}
        {...props}
        aria-label={label}
      >
        {children}
      </Button>
    </ControlTooltip>
  );
}
