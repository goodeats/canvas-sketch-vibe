import { ModeToggle } from '@/components/mode-toggle';
import { Separator } from '@/components/ui/separator';
import { SidebarTrigger } from '@/components/ui/sidebar';
import { PromptWorkspaceDetailsMenu } from './prompt-workspace-details-menu';
import type { PromptWorkspaceDetailsMenuProps } from './prompt-workspace-details-menu';
import { useWorkspaceToolbarActionsMount } from './workspace-toolbar-context';

export interface PromptWorkspaceToolbarProps extends PromptWorkspaceDetailsMenuProps {
  documentTitle: string;
}

export function PromptWorkspaceToolbar({
  documentTitle,
  ...details
}: PromptWorkspaceToolbarProps) {
  const setHeaderActionsMount = useWorkspaceToolbarActionsMount();

  return (
    <header className="flex h-12 shrink-0 items-center gap-2 border-b border-border/50 bg-background/40 px-3 backdrop-blur sm:px-4">
      <SidebarTrigger aria-label="Open sidebar" />
      <Separator orientation="vertical" className="hidden h-6 sm:block" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-base font-semibold" title={documentTitle}>
          {documentTitle}
        </p>
      </div>
      <div
        ref={setHeaderActionsMount ?? undefined}
        className="hidden items-center gap-2 empty:hidden md:flex"
      />
      <PromptWorkspaceDetailsMenu {...details} />
      <ModeToggle />
    </header>
  );
}
