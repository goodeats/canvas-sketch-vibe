import type { ReactNode } from 'react';

interface UnavailableStateProps {
  title: string;
  children: ReactNode;
  setup?: ReactNode;
}

export function UnavailableState({ title, children, setup }: UnavailableStateProps) {
  return (
    <div role="status" className="space-y-1 rounded-lg border bg-muted/40 p-3 text-sm text-muted-foreground">
      <p className="font-medium text-foreground">{title}</p>
      <p>{children}</p>
      {setup ? <p className="pt-1">{setup}</p> : null}
    </div>
  );
}
