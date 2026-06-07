import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeftIcon, DownloadIcon, Loader2Icon, SparklesIcon } from 'lucide-react';
import { toast } from 'sonner';
import { DEFAULT_IMAGE_GENERATION_MODEL_ID } from '@shared/generation';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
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

  const selectedModel = useMemo(
    () => models.find((model) => model.id === modelId),
    [modelId, models]
  );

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

  const latestResult = generateMutation.data;

  return (
    <div className="min-h-svh bg-background text-foreground">
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-8">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="sm" asChild>
            <Link to="/">
              <ArrowLeftIcon data-icon="inline-start" />
              Back to sketches
            </Link>
          </Button>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <SparklesIcon className="size-5" />
              Generate image
            </CardTitle>
            <CardDescription>
              Prompt for a source image, preview it here, then download and upload it into a sketch layer.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-5">
            {!catalogQuery.isLoading && !isProviderReady ? (
              <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-100">
                Hugging Face is not configured. Add <code className="font-mono">HF_TOKEN</code> to a{' '}
                <code className="font-mono">.env</code> file in the project root, then restart the dev server.
              </div>
            ) : null}

            <div className="flex flex-col gap-2">
              <Label htmlFor="generation-prompt">Prompt</Label>
              <Textarea
                id="generation-prompt"
                value={prompt}
                onChange={(event) => setPrompt(event.target.value)}
                placeholder="A geometric mosaic of warm sunset colors over a calm lake"
                rows={4}
                disabled={generateMutation.isPending}
              />
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="generation-model">Model</Label>
              <Select
                value={modelId}
                onValueChange={setModelId}
                disabled={catalogQuery.isLoading || generateMutation.isPending}
              >
                <SelectTrigger id="generation-model" className="w-full">
                  <SelectValue placeholder="Choose a model" />
                </SelectTrigger>
                <SelectContent>
                  {models.map((model) => (
                    <SelectItem key={model.id} value={model.id}>
                      {model.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {selectedModel ? (
                <p className="text-xs text-muted-foreground">
                  Provider: {selectedModel.providerId} · {selectedModel.id}
                </p>
              ) : null}
            </div>

            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                onClick={handleGenerate}
                disabled={!isProviderReady || generateMutation.isPending || catalogQuery.isLoading}
              >
                {generateMutation.isPending ? (
                  <>
                    <Loader2Icon data-icon="inline-start" className="animate-spin" />
                    Generating…
                  </>
                ) : (
                  <>
                    <SparklesIcon data-icon="inline-start" />
                    Generate
                  </>
                )}
              </Button>

              {previewUrl && latestResult ? (
                <Button type="button" variant="outline" onClick={handleDownload}>
                  <DownloadIcon data-icon="inline-start" />
                  Download
                </Button>
              ) : null}
            </div>
          </CardContent>
        </Card>

        {previewUrl && latestResult ? (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Preview</CardTitle>
              <CardDescription>
                {latestResult.image.width} × {latestResult.image.height}px · {latestResult.meta.modelId}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <img
                src={previewUrl}
                alt={latestResult.meta.prompt}
                className="max-h-[70vh] w-full rounded-lg border object-contain"
              />
            </CardContent>
          </Card>
        ) : null}
      </div>
    </div>
  );
}
