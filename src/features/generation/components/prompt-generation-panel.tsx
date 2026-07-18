import type { ReactNode } from 'react';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Loader2Icon, SparklesIcon } from 'lucide-react';
import type { GenerationCreditsResponse, ImageGenerationModelSummary } from '@shared/generation';
import { HuggingFaceCreditsIndicator } from './hugging-face-credits-indicator';

interface GenerationProviderAlertProps {
  show: boolean;
}

export function GenerationProviderAlert({ show }: GenerationProviderAlertProps) {
  if (!show) {
    return null;
  }

  return (
    <div
      role="alert"
      className="rounded-lg border border-amber-600/25 bg-amber-500/10 px-3 py-2 text-sm text-amber-950 dark:border-amber-400/30 dark:bg-amber-500/10 dark:text-amber-50"
    >
      Hugging Face is not configured. Add{' '}
      <code className="rounded bg-amber-950/10 px-1 font-mono text-[0.85em] dark:bg-amber-50/10">
        HF_TOKEN
      </code>{' '}
      to a{' '}
      <code className="rounded bg-amber-950/10 px-1 font-mono text-[0.85em] dark:bg-amber-50/10">
        .env
      </code>{' '}
      file in the project root, then restart the dev server.
    </div>
  );
}

export interface PromptGenerationPanelProps {
  prompt: string;
  onPromptChange: (value: string) => void;
  modelId: string;
  onModelIdChange: (value: string) => void;
  models: ImageGenerationModelSummary[];
  isCatalogLoading?: boolean;
  isProviderReady: boolean;
  isGenerating?: boolean;
  credits?: GenerationCreditsResponse;
  isCreditsLoading?: boolean;
  onGenerate: () => void;
  footer?: ReactNode;
  showHeader?: boolean;
  showGenerateButton?: boolean;
}

export function PromptGenerationPanel({
  prompt,
  onPromptChange,
  modelId,
  onModelIdChange,
  models,
  isCatalogLoading = false,
  isProviderReady,
  isGenerating = false,
  credits,
  isCreditsLoading = false,
  onGenerate,
  footer,
  showHeader = true,
  showGenerateButton = true
}: PromptGenerationPanelProps) {
  const selectedModel = models.find((model) => model.id === modelId);

  return (
    <div className="flex h-full min-h-0 flex-col gap-4">
      {showHeader ? (
        <div className="flex items-start justify-between gap-2">
          <div className="space-y-1">
            <h2 className="text-sm font-semibold tracking-tight">Generate</h2>
            <p className="text-xs leading-relaxed text-muted-foreground">
              Prompt Hugging Face, save locally, and star favorites for layer import.
            </p>
          </div>
          {isProviderReady ? (
            <HuggingFaceCreditsIndicator credits={credits} isLoading={isCreditsLoading} />
          ) : null}
        </div>
      ) : isProviderReady ? (
        <div className="flex justify-end">
          <HuggingFaceCreditsIndicator credits={credits} isLoading={isCreditsLoading} />
        </div>
      ) : null}

      <GenerationProviderAlert show={!isCatalogLoading && !isProviderReady} />

      <div className="flex flex-col gap-2">
        <Label htmlFor="generation-prompt">Prompt</Label>
        <Textarea
          id="generation-prompt"
          value={prompt}
          onChange={(event) => onPromptChange(event.target.value)}
          placeholder="A geometric mosaic of warm sunset colors over a calm lake"
          rows={5}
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

      {showGenerateButton ? (
        <Button
          type="button"
          onClick={onGenerate}
          disabled={!isProviderReady || isGenerating || isCatalogLoading}
          className="w-full md:hidden"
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
      ) : null}

      {footer}
    </div>
  );
}
