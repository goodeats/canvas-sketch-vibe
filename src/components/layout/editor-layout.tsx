import type { ReactNode } from 'react';

import type { AppPanelsLayout } from '@/components/layout/app-panels';
import type { RollsSection } from '@/features/rolls/components/roll-sidebar';
import { RollsShell } from '@/features/rolls/components/rolls-shell';

export type EditorSection = Extract<RollsSection, 'lab' | 'sketches' | 'prompts' | 'templates'>;

/**
 * Editor pages (`/lab`, `/new`, `/sketches/:id`, `/prompts`, `/templates`):
 * nav collapses to an icon rail, canvas in the main stage, one controls edge
 * on the right (desktop) or fullscreen Controls sheet (phone).
 */
export function EditorLayout({
  section = 'lab',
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
  section?: EditorSection;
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
      section={section}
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
