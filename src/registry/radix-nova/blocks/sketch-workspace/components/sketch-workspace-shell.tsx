import type { ReactNode } from 'react';

interface SketchWorkspaceShellProps {
  sidebar: ReactNode;
  preview: ReactNode;
  inspector: ReactNode;
}

export function SketchWorkspaceShell({
  sidebar,
  preview,
  inspector
}: SketchWorkspaceShellProps) {
  return (
    <div className="min-h-svh bg-[radial-gradient(circle_at_top,_rgba(76,201,240,0.12),_transparent_28%),linear-gradient(180deg,_#0b1020_0%,_#111827_100%)] text-foreground">
      <div className="grid min-h-svh lg:grid-cols-[320px_minmax(0,1fr)]">
        <aside className="border-b border-border/70 bg-background/55 backdrop-blur lg:border-r lg:border-b-0">
          {sidebar}
        </aside>
        <main className="min-w-0 p-4 lg:p-6">
          <div className="grid gap-4 xl:grid-cols-[minmax(0,1.25fr)_minmax(360px,0.95fr)]">
            {preview}
            {inspector}
          </div>
        </main>
      </div>
    </div>
  );
}
