import type { ReactNode } from 'react';

import type { AppPanelsLayout } from '@/components/layout/app-panels';
import { RollsShell } from '@/features/rolls/components/rolls-shell';

/**
 * Editor page (`/lab`): nav collapses to an icon rail, canvas in the main stage,
 * one controls edge on the right (desktop) or fullscreen Controls sheet (phone).
 */
export function EditorLayout({
  staging,
  layout,
  className,
  title,
  actions,
  right,
  defaultOpen,
  defaultRightOpen = true,
  children
}: {
  staging: boolean;
  layout?: AppPanelsLayout;
  className?: string;
  title?: ReactNode;
  actions?: ReactNode;
  right?: ReactNode;
  defaultOpen?: boolean;
  defaultRightOpen?: boolean;
  children: ReactNode;
}) {
  return (
    <RollsShell
      section="lab"
      starred={false}
      staging={staging}
      layout={layout}
      className={className}
      headerTitle={title}
      headerActions={actions}
      right={right}
      rightEdge="controls"
      defaultOpen={defaultOpen}
      defaultRightOpen={defaultRightOpen}
    >
      <div data-layout-kind="editor" className="flex min-h-0 min-w-0 flex-1 flex-col">
        {children}
      </div>
    </RollsShell>
  );
}
