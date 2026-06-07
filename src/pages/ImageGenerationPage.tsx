import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { DEFAULT_IMAGE_GENERATION_MODEL_ID } from '@shared/generation';
import { ImageGenerationView } from '@features/generation/components/ImageGenerationView';
import {
  buildGeneratedImageFilename,
  generatedImageToBlobUrl
} from '@features/generation/api/generationClient';
import { useGenerateImage, useGenerationCatalog } from '@features/generation/hooks/useGeneration';

export function ImageGenerationPage() {
  const catalogQuery = useGenerationCatalog();
  const generateMutation = useGenerateImage();

  const [prompt, setPrompt] = useState('');
  const [modelId, setModelId] = useState(DEFAULT_IMAGE_GENERATION_MODEL_ID);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const models = catalogQuery.data?.models ?? [];
  const huggingFaceProvider = catalogQuery.data?.providers.find((provider) => provider.id === 'huggingface');
  const isProviderReady = Boolean(huggingFaceProvider?.configured);
  const defaultModelId = models.find((model) => model.isDefault)?.id ?? DEFAULT_IMAGE_GENERATION_MODEL_ID;

  useEffect(() => {
    if (models.length > 0 && !models.some((model) => model.id === modelId)) {
      setModelId(defaultModelId);
    }
  }, [defaultModelId, modelId, models]);

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  const previewMeta = useMemo(() => {
    const result = generateMutation.data;

    if (!result) {
      return null;
    }

    return {
      width: result.image.width,
      height: result.image.height,
      modelId: result.meta.modelId,
      prompt: result.meta.prompt
    };
  }, [generateMutation.data]);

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

      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }

      setPreviewUrl(generatedImageToBlobUrl(result.image));
      toast.success('Image generated.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not generate image.');
    }
  };

  const handleDownload = () => {
    const result = generateMutation.data;

    if (!previewUrl || !result) {
      return;
    }

    const anchor = document.createElement('a');
    anchor.href = previewUrl;
    anchor.download = buildGeneratedImageFilename(result.meta, result.image.mimeType);
    anchor.click();
  };

  return (
    <ImageGenerationView
      prompt={prompt}
      onPromptChange={setPrompt}
      modelId={modelId}
      onModelIdChange={setModelId}
      models={models}
      isCatalogLoading={catalogQuery.isLoading}
      isProviderReady={isProviderReady}
      isGenerating={generateMutation.isPending}
      previewUrl={previewUrl}
      previewMeta={previewMeta}
      onGenerate={handleGenerate}
      onDownload={handleDownload}
    />
  );
}
