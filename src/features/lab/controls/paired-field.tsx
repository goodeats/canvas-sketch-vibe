import type { ReactNode } from 'react';

export function PairedField({ children }: { children: ReactNode }) {
  return <div className="grid min-w-0 grid-cols-2 gap-2">{children}</div>;
}
