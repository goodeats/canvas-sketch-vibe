import { PromptDocumentMenu } from '@/registry/radix-nova/blocks/sketch-workspace/components/prompt-document-menu';
import {
  PromptGenerateCluster,
  type PromptGenerateStatus
} from '@/registry/radix-nova/blocks/sketch-workspace/components/prompt-generate-cluster';
import {
  WorkspaceInspectorMobileActionsSlot,
  WorkspaceToolbarActionsSlot
} from '@/registry/radix-nova/blocks/sketch-workspace/components/workspace-toolbar-context';

export type { PromptGenerateStatus };

export interface PromptWorkspaceActionsProps {
  status: PromptGenerateStatus;
  canGenerate: boolean;
  isGenerating: boolean;
  onGenerate: () => void;
  hasSelection: boolean;
  isStarred?: boolean;
  isUpdating?: boolean;
  onToggleStar?: () => void;
  onRename?: () => void;
  onDelete?: () => void;
}

export function PromptWorkspaceActions({
  status,
  canGenerate,
  isGenerating,
  onGenerate,
  hasSelection,
  isStarred,
  isUpdating,
  onToggleStar,
  onRename,
  onDelete
}: PromptWorkspaceActionsProps) {
  const actions = (
    <>
      <PromptGenerateCluster
        status={status}
        canGenerate={canGenerate}
        isGenerating={isGenerating}
        onGenerate={onGenerate}
      />
      <PromptDocumentMenu
        hasSelection={hasSelection}
        isStarred={isStarred}
        isUpdating={isUpdating}
        onToggleStar={onToggleStar}
        onRename={onRename}
        onDelete={onDelete}
      />
    </>
  );

  return (
    <>
      <WorkspaceToolbarActionsSlot>{actions}</WorkspaceToolbarActionsSlot>
      <WorkspaceInspectorMobileActionsSlot>{actions}</WorkspaceInspectorMobileActionsSlot>
    </>
  );
}
