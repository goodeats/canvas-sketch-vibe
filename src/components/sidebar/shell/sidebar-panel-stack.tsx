import type { ReactNode } from 'react';

export function SidebarPanelStack({ children }: { children: ReactNode }) {
  return (
    <div className="overflow-hidden rounded-xl border border-border/70 bg-card/95">
      {children}
    </div>
  );
}
