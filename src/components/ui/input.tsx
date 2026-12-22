import { cva, type VariantProps } from 'class-variance-authority';
import type * as React from 'react';

import { cn } from '@/lib/utils';

const inputVariants = cva(
  'w-full min-w-0 rounded-lg border border-hairline bg-surface-raised px-2.5 py-1 text-foreground transition-colors outline-none file:inline-flex file:h-6 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground hover:border-hairline-strong focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-surface-sunken disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40',
  {
    variants: {
      density: {
        default: 'h-8 text-base md:text-sm',
        compact: 'h-(--control-height-compact) text-sm',
        comfortable: 'h-(--control-height) text-base',
        touch: 'h-(--control-height-touch) min-h-(--control-height-touch) text-base'
      }
    },
    defaultVariants: {
      density: 'default'
    }
  }
);

function Input({
  className,
  type,
  density = 'default',
  ...props
}: React.ComponentProps<'input'> & VariantProps<typeof inputVariants>) {
  return (
    <input
      type={type}
      data-slot="input"
      data-density={density}
      className={cn(inputVariants({ density }), className)}
      {...props}
    />
  );
}

export { Input, inputVariants };
