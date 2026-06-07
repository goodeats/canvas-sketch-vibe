import { Link } from 'react-router-dom';
import { ArrowLeftIcon, DownloadIcon, Loader2Icon, SparklesIcon } from 'lucide-react';
import type { ImageGenerationModelSummary } from '@shared/generation';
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

export interface ImageGenerationPreviewMeta {
  width: number;
  height: number;
  modelId: string;
  prompt: string;
}

export interface ImageGenerationViewProps {
  prompt: string;
  onPromptChange: (value: string) => void;
  modelId: string;
  onModelIdChange: (value: string) => void;
  models: ImageGenerationModelSummary[];
  isCatalogLoading?: boolean;
  isProviderReady: boolean;
  isGenerating?: boolean;
  previewUrl?: string | null;
  previewMeta?: ImageGenerationPreviewMeta | null;
  onGenerate: () => void;
  onDownload: () => void;
}

export function ImageGenerationView({
  prompt,
  onPromptChange,
  modelId,
  onModelIdChange,
  models,
  isCatalogLoading = false,
  isProviderReady,
  isGenerating = false,
  previewUrl = null,
  previewMeta = null,
  onGenerate,
  onDownload
}: ImageGenerationViewProps) {
  const selectedModel = models.find((model) => model.id === modelId);
  const showProviderWarning = !isCatalogLoading && !isProviderReady;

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
            {showProviderWarning ? (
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
                onChange={(event) => onPromptChange(event.target.value)}
                placeholder="A geometric mosaic of warm sunset colors over a calm lake"
                rows={4}
                disabled={isGenerating}
              />
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="generation-model">Model</Label>
              <Select
                value={modelId}
                onValueChange={onModelIdChange}
                disabled={isCatalogLoading || isGenerating}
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
                onClick={onGenerate}
                disabled={!isProviderReady || isGenerating || isCatalogLoading}
              >
                {isGenerating ? (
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

              {previewUrl && previewMeta ? (
                <Button type="button" variant="outline" onClick={onDownload}>
                  <DownloadIcon data-icon="inline-start" />
                  Download
                </Button>
              ) : null}
            </div>
          </CardContent>
        </Card>

        {previewUrl && previewMeta ? (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Preview</CardTitle>
              <CardDescription>
                {previewMeta.width} × {previewMeta.height}px · {previewMeta.modelId}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <img
                src={previewUrl}
                alt={previewMeta.prompt}
                className="max-h-[70vh] w-full rounded-lg border object-contain"
              />
            </CardContent>
          </Card>
        ) : null}
      </div>
    </div>
  );
}
