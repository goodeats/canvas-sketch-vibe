import {
  GenerationUnavailable,
  PromptGenerationPanel
} from '@features/generation/components/prompt-generation-panel';
import { PromptLibraryGrid, PromptLibraryPreview } from '@features/generation/components/prompt-library-grid';
import { PromptLibrarySidebar } from '@features/generation/components/prompt-library-sidebar';
import { PromptWorkspaceActions } from '@features/generation/components/prompt-workspace-actions';
import { RenamePromptDialog } from '@features/generation/components/rename-prompt-dialog';
import { useGenerateImage, useGenerationCredits } from '@features/generation/hooks/use-generation';
import { usePromptActions } from '@features/generation/hooks/use-prompt-actions';
import type { PromptWorkspaceMode } from '@features/generation/model/prompt-workspace-mode';
import { usePostHog } from '@posthog/react';
import {
  DEFAULT_IMAGE_GENERATION_MODEL_ID,
  type ImageGenerationCatalogResponse,
  type PromptLibraryItem
} from '@shared/generation';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { EditorLayout } from '@/components/layout/editor-layout';
import { WorkspaceControls } from '@/components/layout/workspace-controls';
import { PageTitle } from '@/components/ui/section-header';
import type { PromptGenerateStatus } from '@/registry/radix-nova/blocks/sketch-workspace/components/prompt-generate-cluster';
import {
  PromptInspectorHeader,
  PromptPreviewPanel
} from '@/registry/radix-nova/blocks/sketch-workspace/components/prompt-workspace-chrome';
import { PromptWorkspaceDetailsMenu } from '@/registry/radix-nova/blocks/sketch-workspace/components/prompt-workspace-details-menu';
import { SketchWorkspaceShell } from '@/registry/radix-nova/blocks/sketch-workspace/components/sketch-workspace-shell';
import { WorkspaceHeaderActionsMount } from '@/registry/radix-nova/blocks/sketch-workspace/components/workspace-header-actions-mount';
import { WorkspaceToolbarActionsProvider } from '@/registry/radix-nova/blocks/sketch-workspace/components/workspace-toolbar-context';

export interface PromptWorkspaceProps {
  mode: PromptWorkspaceMode;
  catalog: ImageGenerationCatalogResponse;
  items: PromptLibraryItem[];
  staging: boolean;
  /** Required when `mode` is `detail`. */
  promptId?: string;
}

export function PromptWorkspace({ mode, promptId, catalog, items, staging }: PromptWorkspaceProps) {
  const posthog = usePostHog();
  const navigate = useNavigate();
  const selectedPromptId = mode === 'detail' ? promptId : undefined;

  const generateMutation = useGenerateImage();
  const { isUpdating, updatePrompt, deletePrompt } = usePromptActions();

  const [prompt, setPrompt] = useState('');
  const [modelId, setModelId] = useState(DEFAULT_IMAGE_GENERATION_MODEL_ID);
  const [isRenameOpen, setIsRenameOpen] = useState(false);

  const models = catalog.models;
  const huggingFaceProvider = catalog.providers.find((provider) => provider.id === 'huggingface');
  const isProviderReady = Boolean(huggingFaceProvider?.configured);
  const creditsQuery = useGenerationCredits(isProviderReady);
  const defaultModelId = models.find((model) => model.isDefault)?.id ?? DEFAULT_IMAGE_GENERATION_MODEL_ID;

  const selectedItem = useMemo(
    () => items.find((item) => item.id === selectedPromptId) ?? null,
    [items, selectedPromptId]
  );

  const selectedModel = models.find((model) => model.id === modelId);

  useEffect(() => {
    if (models.length > 0 && !models.some((model) => model.id === modelId)) {
      setModelId(defaultModelId);
    }
  }, [defaultModelId, modelId, models]);

  const handleGenerate = async () => {
    const trimmedPrompt = prompt.trim();

    if (!trimmedPrompt) {
      toast.error('Enter a prompt.');
      return;
    }

    if (!isProviderReady) {
      return;
    }

    try {
      const result = await generateMutation.mutateAsync({
        prompt: trimmedPrompt,
        modelId
      });
      posthog.capture('image_generated', { model_id: modelId });
      navigate(`/prompts/${result.libraryItem.id}`);
      void creditsQuery.refetch();
      toast.success('Image generated and saved.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not generate image.');
    }
  };

  const handleToggleStar = (item: { id: string; starred: boolean }) => {
    updatePrompt(item.id, { starred: !item.starred });
  };

  const handleRename = async (item: { id: string }, name: string) => {
    updatePrompt(item.id, { name });
    toast.success('Prompt renamed.');
    setIsRenameOpen(false);
  };

  const handleDelete = (item: { id: string }) => {
    deletePrompt(item.id);
    toast.success('Prompt deleted.');
  };

  const isGenerating = generateMutation.isPending;
  const showLibrary = isProviderReady || items.length > 0;
  const canGenerate = isProviderReady && prompt.trim().length > 0;

  const generateStatus: PromptGenerateStatus = isGenerating
    ? 'generating'
    : !isProviderReady
      ? 'blocked'
      : 'ready';

  const documentTitle = selectedItem?.name ?? 'Prompt library';
  const previewDescription =
    selectedItem?.prompt ??
    (prompt.trim() ||
      (isProviderReady
        ? 'Generated images appear here after you run a prompt from the Generate panel.'
        : 'Prompt library'));

  const inspectorSummary = selectedItem
    ? `${selectedItem.modelId}${selectedItem.starred ? ' · Starred' : ''}`
    : selectedModel
      ? `${selectedModel.label} · ${selectedModel.providerId}`
      : 'Choose a model and enter a prompt';

  return (
    <WorkspaceToolbarActionsProvider>
      <EditorLayout
        section="prompts"
        staging={staging}
        title={<PageTitle>{documentTitle}</PageTitle>}
        actions={
          <>
            <WorkspaceHeaderActionsMount className="hidden md:flex" />
            <PromptWorkspaceDetailsMenu
              promptText={selectedItem?.prompt ?? (prompt.trim() || undefined)}
              modelLabel={selectedItem?.modelId ?? selectedModel?.label}
              providerLabel={selectedItem?.providerId ?? selectedModel?.providerId}
              filename={selectedItem?.filename}
              dimensions={selectedItem ? `${selectedItem.width}×${selectedItem.height}` : undefined}
            />
          </>
        }
        right={
          <WorkspaceControls>
            {showLibrary ? (
              <PromptLibrarySidebar
                items={items}
                selectedPromptId={selectedPromptId}
                isLoading={false}
                onToggleStar={handleToggleStar}
                onRename={handleRename}
                onDelete={handleDelete}
                isUpdating={isUpdating}
              />
            ) : null}
          </WorkspaceControls>
        }
      >
        <SketchWorkspaceShell
          embedded
          variant="prompt"
          documentTitle={documentTitle}
          promptText={selectedItem?.prompt ?? (prompt.trim() || undefined)}
          modelLabel={selectedItem?.modelId ?? selectedModel?.label}
          providerLabel={selectedItem?.providerId ?? selectedModel?.providerId}
          filename={selectedItem?.filename}
          dimensions={selectedItem ? `${selectedItem.width}×${selectedItem.height}` : undefined}
          preview={
            <PromptPreviewPanel description={previewDescription}>
              {!isProviderReady ? <GenerationUnavailable /> : null}
              {mode === 'detail' ? (
                <PromptLibraryPreview item={selectedItem} />
              ) : showLibrary ? (
                <PromptLibraryGrid items={items} selectedPromptId={selectedPromptId} />
              ) : null}
            </PromptPreviewPanel>
          }
          inspector={
            <div className="space-y-4">
              <PromptInspectorHeader summary={inspectorSummary} filename={selectedItem?.filename} />
              <PromptWorkspaceActions
                status={generateStatus}
                canGenerate={canGenerate}
                isGenerating={isGenerating}
                onGenerate={() => void handleGenerate()}
                hasSelection={Boolean(selectedItem)}
                isStarred={selectedItem?.starred}
                isUpdating={isUpdating}
                onToggleStar={() => selectedItem && handleToggleStar(selectedItem)}
                onRename={() => setIsRenameOpen(true)}
                onDelete={() => selectedItem && handleDelete(selectedItem)}
              />
              <PromptGenerationPanel
                prompt={prompt}
                onPromptChange={setPrompt}
                modelId={modelId}
                onModelIdChange={setModelId}
                models={models}
                isCatalogLoading={false}
                isProviderReady={isProviderReady}
                isGenerating={isGenerating}
                credits={creditsQuery.data}
                isCreditsLoading={creditsQuery.isLoading}
                onGenerate={() => void handleGenerate()}
                showAvailability={false}
                showHeader={false}
                showGenerateButton={false}
              />
            </div>
          }
        />
      </EditorLayout>

      {selectedItem ? (
        <RenamePromptDialog
          open={isRenameOpen}
          defaultName={selectedItem.name}
          isSubmitting={isUpdating}
          onOpenChange={setIsRenameOpen}
          onSubmit={(name) => handleRename(selectedItem, name)}
        />
      ) : null}
    </WorkspaceToolbarActionsProvider>
  );
}
