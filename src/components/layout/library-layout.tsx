import type { ReactNode } from 'react';

import type { AppPanelsLayout } from '@/components/layout/app-panels';
import type { RollsSection } from '@/features/rolls/components/roll-sidebar';
import { RollsShell } from '@/features/rolls/components/rolls-shell';

/**
 * Library pages (`/`, `/rolls`, `/rolls/starred`, `/dashboard`): left nav, no empty
 * right column. Pass `right` only when the page has a real controls edge.
 */
export function LibraryLayout({
  section,
  starred = false,
  staging,
  layout,
  className,
  title,
  actions,
  right,
  defaultOpen,
  children
}: {
  section: RollsSection;
  starred?: boolean;
  staging: boolean;
  layout?: AppPanelsLayout;
  className?: string;
  title?: ReactNode;
  actions?: ReactNode;
  right?: ReactNode;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  return (
    <RollsShell
      section={section}
      starred={starred}
      staging={staging}
      layout={layout}
      className={className}
      headerTitle={title}
      headerActions={actions}
      right={right}
      defaultOpen={defaultOpen}
    >
      <div data-layout-kind="library" className="flex min-w-0 flex-1 flex-col">
        {children}
      </div>
    </RollsShell>
  );
}
