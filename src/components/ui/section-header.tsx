import type { ReactNode } from 'react';

import { cn } from '@/lib/utils';

/** Page title that lives in the unified app header. */
export function PageTitle({ children, className }: { children: ReactNode; className?: string }) {
  return <h1 className={cn('page-title', className)}>{children}</h1>;
}

/**
 * Section title row: optional eyebrow, title, description, and a trailing actions slot.
 * Use this instead of a one-off heading + paragraph pair.
 */
export function SectionHeader({
  eyebrow,
  title,
  description,
  actions,
  as: Title = 'h2',
  className
}: {
  eyebrow?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  as?: 'h1' | 'h2' | 'h3';
  className?: string;
}) {
  return (
    <div
      data-slot="section-header"
      className={cn('flex min-w-0 items-start justify-between gap-3', className)}
    >
      <div className="flex min-w-0 flex-col gap-1">
        {eyebrow ? <p className="eyebrow">{eyebrow}</p> : null}
        <Title className="text-sm font-medium tracking-tight text-foreground">{title}</Title>
        {description ? <p className="text-sm leading-6 text-muted-foreground">{description}</p> : null}
      </div>
      {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
    </div>
  );
}
