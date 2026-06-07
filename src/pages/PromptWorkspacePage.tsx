import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { DEFAULT_IMAGE_GENERATION_MODEL_ID } from '@shared/generation';
import { WorkspaceModeToggle } from '@/components/layout/WorkspaceModeToggle';
import { SketchSidebarPanel } from '@/registry/radix-nova/blocks/sketch-workspace/components/sketch-sidebar-panel';
import { SketchWorkspaceShell } from '@/registry/radix-nova/blocks/sketch-workspace/components/sketch-workspace-shell';
import { PromptGenerationPanel } from '@features/generation/components/PromptGenerationPanel';
import {
  PromptLibraryGrid,
  PromptLibraryPreview
} from '@features/generation/components/PromptLibraryGrid';
import { PromptLibrarySidebar } from '@features/generation/components/PromptLibrarySidebar';
import {
  useDeletePromptLibraryItem,
  useGenerateImage,
  useGenerationCatalog,
  useGenerationCredits,
  usePromptLibrary,
  useUpdatePromptLibraryItem
} from '@features/generation/hooks/useGeneration';

export function PromptWorkspacePage() {
  const navigate = useNavigate();
  const { promptId } = useParams();

  const catalogQuery = useGenerationCatalog();
  const creditsQuery = useGenerationCredits();
  const libraryQuery = usePromptLibrary();
  const generateMutation = useGenerateImage();
  const updateMutation = useUpdatePromptLibraryItem();
  const deleteMutation = useDeletePromptLibraryItem();

  const [prompt, setPrompt] = useState('');
  const [modelId, setModelId] = useState(DEFAULT_IMAGE_GENERATION_MODEL_ID);

  const models = catalogQuery.data?.models ?? [];
  const items = libraryQuery.data?.items ?? [];
  const huggingFaceProvider = catalogQuery.data?.providers.find((provider) => provider.id === 'huggingface');
  const isProviderReady = Boolean(huggingFaceProvider?.configured);
  const defaultModelId = models.find((model) => model.isDefault)?.id ?? DEFAULT_IMAGE_GENERATION_MODEL_ID;

  const selectedItem = useMemo(
    () => items.find((item) => item.id === promptId) ?? null,
    [items, promptId]
  );

  useEffect(() => {
    if (models.length > 0 && !models.some((model) => model.id === modelId)) {
      setModelId(defaultModelId);
    }
  }, [defaultModelId, modelId, models]);

  useEffect(() => {
    if (promptId && items.length > 0 && !selectedItem) {
      navigate('/prompts', { replace: true });
    }
  }, [items.length, navigate, promptId, selectedItem]);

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
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not rename prompt.');
      throw error;
    }
  };

  const handleDelete = async (item: { id: string }) => {
    try {
      await deleteMutation.mutateAsync(item.id);
      if (promptId === item.id) {
        navigate('/prompts');
      }
      toast.success('Prompt deleted.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not delete prompt.');
    }
  };

  const isUpdating = updateMutation.isPending || deleteMutation.isPending;

  return (
    <SketchWorkspaceShell
      headerTitle="Canvas Sketch Vibe"
      headerSubtitle="Prompt library, generation, and starred imports"
      sidebar={(
        <SketchSidebarPanel>
          <div className="flex h-full min-h-0 flex-col gap-4">
            <WorkspaceModeToggle />
            <div className="min-h-0 flex-1 overflow-y-auto">
              <PromptLibrarySidebar
                items={items}
                selectedPromptId={promptId}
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
        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden">
          {promptId ? (
            <PromptLibraryPreview item={selectedItem} />
          ) : (
            <PromptLibraryGrid items={items} selectedPromptId={promptId} />
          )}
        </div>
      )}
      inspector={(
        <PromptGenerationPanel
          prompt={prompt}
          onPromptChange={setPrompt}
          modelId={modelId}
          onModelIdChange={setModelId}
          models={models}
          isCatalogLoading={catalogQuery.isLoading}
          isProviderReady={isProviderReady}
          isGenerating={generateMutation.isPending}
          credits={creditsQuery.data}
          isCreditsLoading={creditsQuery.isLoading}
          onGenerate={handleGenerate}
        />
      )}
    />
  );
}
