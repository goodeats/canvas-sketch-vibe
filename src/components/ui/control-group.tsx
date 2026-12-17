import type { ComponentProps, ReactNode } from 'react';

import { cn } from '@/lib/utils';

/**
 * One hairline around a row of controls. Children sit flush so inputs and icon
 * buttons do not each draw their own border.
 */
export function ControlGroup({
  children,
  className,
  ...props
}: { children: ReactNode } & Omit<ComponentProps<'div'>, 'children'>) {
  return (
    <div
      data-slot="control-group"
      {...props}
      className={cn(
        'flex min-w-0 items-stretch gap-px rounded-lg border border-hairline bg-surface-sunken p-px',
        '[&>[data-slot=input]]:h-auto [&>[data-slot=input]]:min-h-11 [&>[data-slot=input]]:flex-1 [&>[data-slot=input]]:rounded-md [&>[data-slot=input]]:border-0 [&>[data-slot=input]]:bg-surface-raised [&>[data-slot=input]]:shadow-none',
        '[&>[data-slot=button]]:rounded-md [&>[data-slot=button]]:border-0 [&>[data-slot=button]]:bg-surface-raised [&>[data-slot=button]]:shadow-none',
        className
      )}
    >
      {children}
    </div>
  );
}
