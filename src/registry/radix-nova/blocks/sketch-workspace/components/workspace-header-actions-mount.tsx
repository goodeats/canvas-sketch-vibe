import { cn } from '@/lib/utils';
import { useWorkspaceToolbarActionsMount } from './workspace-toolbar-context';

/** Mount point for Save / Generate clusters portaled into the shared app header. */
export function WorkspaceHeaderActionsMount({ className }: { className?: string }) {
  const setHeaderActionsMount = useWorkspaceToolbarActionsMount();

  return (
    <div
      ref={setHeaderActionsMount ?? undefined}
      className={cn('flex items-center gap-2 empty:hidden', className)}
    />
  );
}
