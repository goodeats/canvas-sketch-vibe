import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { DEFAULT_IMAGE_GENERATION_MODEL_ID } from '@shared/generation';
import { WorkspaceModeSelect } from '@/components/layout/workspace-mode-toggle';
import {
  PromptInspectorHeader,
  PromptPreviewPanel
} from '@/registry/radix-nova/blocks/sketch-workspace/components/prompt-workspace-chrome';
import { SketchSidebarPanel } from '@/registry/radix-nova/blocks/sketch-workspace/components/sketch-sidebar-panel';
import { SketchWorkspaceShell } from '@/registry/radix-nova/blocks/sketch-workspace/components/sketch-workspace-shell';
import type { PromptGenerateStatus } from '@/registry/radix-nova/blocks/sketch-workspace/components/prompt-generate-cluster';
import { PromptGenerationPanel } from '@features/generation/components/prompt-generation-panel';
import {
  PromptLibraryGrid,
  PromptLibraryPreview
} from '@features/generation/components/prompt-library-grid';
import { PromptLibrarySidebar } from '@features/generation/components/prompt-library-sidebar';
import { PromptWorkspaceActions } from '@features/generation/components/prompt-workspace-actions';
import { RenamePromptDialog } from '@features/generation/components/rename-prompt-dialog';
import {
  useDeletePromptLibraryItem,
  useGenerateImage,
  useGenerationCatalog,
  useGenerationCredits,
  usePromptLibrary,
  useUpdatePromptLibraryItem
} from '@features/generation/hooks/use-generation';
import type { PromptWorkspaceMode } from '@features/generation/model/prompt-workspace-mode';

export interface PromptWorkspaceProps {
  mode: PromptWorkspaceMode;
  /** Required when `mode` is `detail`. */
  promptId?: string;
}

export function PromptWorkspace({ mode, promptId }: PromptWorkspaceProps) {
  const navigate = useNavigate();
  const selectedPromptId = mode === 'detail' ? promptId : undefined;

  const catalogQuery = useGenerationCatalog();
  const creditsQuery = useGenerationCredits();
  const libraryQuery = usePromptLibrary();
  const generateMutation = useGenerateImage();
  const updateMutation = useUpdatePromptLibraryItem();
  const deleteMutation = useDeletePromptLibraryItem();

  const [prompt, setPrompt] = useState('');
  const [modelId, setModelId] = useState(DEFAULT_IMAGE_GENERATION_MODEL_ID);
  const [isRenameOpen, setIsRenameOpen] = useState(false);

  const models = catalogQuery.data?.models ?? [];
  const items = libraryQuery.data?.items ?? [];
  const huggingFaceProvider = catalogQuery.data?.providers.find((provider) => provider.id === 'huggingface');
  const isProviderReady = Boolean(huggingFaceProvider?.configured);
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

  useEffect(() => {
    if (mode === 'detail' && selectedPromptId && items.length > 0 && !selectedItem) {
      navigate('/prompts', { replace: true });
    }
  }, [items.length, mode, navigate, selectedItem, selectedPromptId]);

  const handleGenerate = async () => {
    const trimmedPrompt = prompt.trim();

    if (!trimmedPrompt) {
      toast.error('Enter a prompt.');
      return;
    }

    if (!isProviderReady) {
      toast.error('Hugging Face is not configured on the server.');
      return;
    }

    try {
      const result = await generateMutation.mutateAsync({
        prompt: trimmedPrompt,
        modelId
      });
      navigate(`/prompts/${result.libraryItem.id}`);
      void creditsQuery.refetch();
      toast.success('Image generated and saved.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not generate image.');
    }
  };

  const handleToggleStar = async (item: { id: string; starred: boolean }) => {
    try {
      await updateMutation.mutateAsync({
        id: item.id,
        input: { starred: !item.starred }
      });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not update prompt.');
    }
  };

  const handleRename = async (item: { id: string }, name: string) => {
    try {
      await updateMutation.mutateAsync({
        id: item.id,
        input: { name }
      });
      toast.success('Prompt renamed.');
      setIsRenameOpen(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not rename prompt.');
      throw error;
    }
  };

  const handleDelete = async (item: { id: string }) => {
    try {
      await deleteMutation.mutateAsync(item.id);
      if (selectedPromptId === item.id) {
        navigate('/prompts');
      }
      toast.success('Prompt deleted.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not delete prompt.');
    }
  };

  const isUpdating = updateMutation.isPending || deleteMutation.isPending;
  const isGenerating = generateMutation.isPending;
  const canGenerate = isProviderReady && !catalogQuery.isLoading && prompt.trim().length > 0;

  const generateStatus: PromptGenerateStatus = isGenerating
    ? 'generating'
    : !isProviderReady && !catalogQuery.isLoading
      ? 'blocked'
      : 'ready';

  const documentTitle = selectedItem?.name ?? 'Prompt library';
  const previewDescription =
    selectedItem?.prompt ??
    (prompt.trim() ||
      'Generated images appear here after you run a prompt from the Generate panel.');

  const inspectorSummary = selectedItem
    ? `${selectedItem.modelId}${selectedItem.starred ? ' · Starred' : ''}`
    : selectedModel
      ? `${selectedModel.label} · ${selectedModel.providerId}`
      : 'Choose a model and enter a prompt';

  return (
    <>
      <SketchWorkspaceShell
        variant="prompt"
        documentTitle={documentTitle}
        promptText={selectedItem?.prompt ?? (prompt.trim() || undefined)}
        modelLabel={selectedItem?.modelId ?? selectedModel?.label}
        providerLabel={selectedItem?.providerId ?? selectedModel?.providerId}
        filename={selectedItem?.filename}
        dimensions={
          selectedItem ? `${selectedItem.width}×${selectedItem.height}` : undefined
        }
        sidebar={(
          <SketchSidebarPanel>
            <div className="flex h-full min-h-0 flex-col gap-5">
              <WorkspaceModeSelect />
              <div className="min-h-0 flex-1 overflow-y-auto border-t border-border/50 pt-4">
                <PromptLibrarySidebar
                  items={items}
                  selectedPromptId={selectedPromptId}
                  isLoading={libraryQuery.isLoading}
                  onToggleStar={handleToggleStar}
                  onRename={handleRename}
                  onDelete={handleDelete}
                  isUpdating={isUpdating}
                />
              </div>
            </div>
          </SketchSidebarPanel>
        )}
        preview={(
          <PromptPreviewPanel description={previewDescription}>
            {mode === 'detail' ? (
              <PromptLibraryPreview item={selectedItem} />
            ) : (
              <PromptLibraryGrid items={items} selectedPromptId={selectedPromptId} />
            )}
          </PromptPreviewPanel>
        )}
        inspector={(
          <div className="space-y-4">
            <PromptInspectorHeader
              summary={inspectorSummary}
              filename={selectedItem?.filename}
            />
            <PromptWorkspaceActions
              status={generateStatus}
              canGenerate={canGenerate}
              isGenerating={isGenerating}
              onGenerate={() => void handleGenerate()}
              hasSelection={Boolean(selectedItem)}
              isStarred={selectedItem?.starred}
              isUpdating={isUpdating}
              onToggleStar={() => selectedItem && void handleToggleStar(selectedItem)}
              onRename={() => setIsRenameOpen(true)}
              onDelete={() => selectedItem && void handleDelete(selectedItem)}
            />
            <PromptGenerationPanel
              prompt={prompt}
              onPromptChange={setPrompt}
              modelId={modelId}
              onModelIdChange={setModelId}
              models={models}
              isCatalogLoading={catalogQuery.isLoading}
              isProviderReady={isProviderReady}
              isGenerating={isGenerating}
              credits={creditsQuery.data}
              isCreditsLoading={creditsQuery.isLoading}
              onGenerate={() => void handleGenerate()}
              showHeader={false}
              showGenerateButton={false}
            />
          </div>
        )}
      />

      {selectedItem ? (
        <RenamePromptDialog
          open={isRenameOpen}
          defaultName={selectedItem.name}
          isSubmitting={isUpdating}
          onOpenChange={setIsRenameOpen}
          onSubmit={(name) => handleRename(selectedItem, name)}
        />
      ) : null}
    </>
  );
}
