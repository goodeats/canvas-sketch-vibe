import type { ReactNode } from 'react';

import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';

/**
 * Label and control on one rhythm.
 * `stack` is for narrow popovers and inspectors. `split` puts the label beside the control from `sm` up.
 */
export function FieldRow({
  label,
  htmlFor,
  children,
  description,
  layout = 'stack',
  className
}: {
  label: ReactNode;
  htmlFor?: string;
  children: ReactNode;
  description?: ReactNode;
  layout?: 'stack' | 'split';
  className?: string;
}) {
  return (
    <div
      data-slot="field-row"
      data-layout={layout}
      className={cn(
        'grid min-w-0 items-center gap-1.5',
        layout === 'split' && 'sm:grid-cols-[minmax(7.5rem,0.38fr)_minmax(0,1fr)] sm:gap-x-3 sm:gap-y-1',
        className
      )}
    >
      <Label htmlFor={htmlFor} className="text-label">
        {label}
      </Label>
      <div className="min-w-0">{children}</div>
      {description ? (
        <p className={cn('text-xs leading-5 text-muted-foreground', layout === 'split' && 'sm:col-start-2')}>
          {description}
        </p>
      ) : null}
    </div>
  );
}
