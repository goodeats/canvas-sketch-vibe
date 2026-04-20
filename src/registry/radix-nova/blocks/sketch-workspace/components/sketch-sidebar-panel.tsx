import type { ReactNode } from 'react';

interface SketchSidebarPanelProps {
  children: ReactNode;
}

export function SketchSidebarPanel({ children }: SketchSidebarPanelProps) {
  return (
    <div className="flex h-full min-h-0 flex-col px-5 py-5 lg:px-6 lg:py-6">
      {children}
    </div>
  );
}
