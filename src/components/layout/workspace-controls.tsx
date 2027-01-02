import type { ReactNode } from 'react';

import { WorkspaceModeSelect } from '@/components/layout/workspace-mode-toggle';

/** Controls edge for sketch, prompt, and template workspaces: mode switch + list. */
export function WorkspaceControls({ children }: { children: ReactNode }) {
  return (
    <div className="flex h-full min-h-0 flex-col gap-4 overflow-hidden p-3">
      <WorkspaceModeSelect />
      <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
    </div>
  );
}
