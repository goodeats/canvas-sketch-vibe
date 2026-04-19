import type { ReactNode } from 'react';

interface SketchSidebarPanelProps {
  children: ReactNode;
}

export function SketchSidebarPanel({ children }: SketchSidebarPanelProps) {
  return (
    <div className="flex h-full min-h-svh flex-col px-4 py-5 lg:px-5 lg:py-6">
      {children}
    </div>
  );
}
