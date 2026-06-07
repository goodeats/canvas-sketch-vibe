import type { Meta, StoryObj } from '@storybook/react';
import { useState } from 'react';
import { ImageGenerationView } from './ImageGenerationView';
import { imageGenerationDecorator } from '../stories/decorators';
import {
  generationNoopHandlers,
  mockGenerationCatalogConfigured,
  mockGenerationModels,
  mockGenerationPreviewMeta,
  mockGenerationPreviewUrl,
  mockGenerationPrompt
} from '../stories/fixtures';
import { DEFAULT_IMAGE_GENERATION_MODEL_ID } from '@shared/generation';

const meta = {
  title: 'Generation/Image Generation',
  component: ImageGenerationView,
  decorators: [imageGenerationDecorator],
  parameters: {
    layout: 'fullscreen'
  },
  args: {
    prompt: '',
    modelId: DEFAULT_IMAGE_GENERATION_MODEL_ID,
    models: mockGenerationModels,
    isCatalogLoading: false,
    isProviderReady: true,
    isGenerating: false,
    previewUrl: null,
    previewMeta: null,
    onGenerate: generationNoopHandlers.onGenerate,
    onDownload: generationNoopHandlers.onDownload,
    onPromptChange: generationNoopHandlers.onPromptChange,
    onModelIdChange: generationNoopHandlers.onModelIdChange
  }
} satisfies Meta<typeof ImageGenerationView>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = {
  name: 'Ready (empty prompt)',
  parameters: {
    docs: {
      description: {
        story: 'Provider configured, catalog loaded, waiting for a prompt.'
      }
    }
  }
};

export const WithPrompt: Story = {
  args: {
    prompt: mockGenerationPrompt
  }
};

export const ProviderNotConfigured: Story = {
  name: 'Provider not configured',
  args: {
    prompt: mockGenerationPrompt,
    isProviderReady: false
  },
  parameters: {
    docs: {
      description: {
        story: 'Shown when HF_TOKEN is missing on the server.'
      }
    }
  }
};

export const CatalogLoading: Story = {
  name: 'Catalog loading',
  args: {
    models: [],
    isCatalogLoading: true,
    isProviderReady: false
  }
};

export const Generating: Story = {
  args: {
    prompt: mockGenerationPrompt,
    isGenerating: true
  }
};

export const WithPreview: Story = {
  args: {
    prompt: mockGenerationPrompt,
    previewUrl: mockGenerationPreviewUrl,
    previewMeta: mockGenerationPreviewMeta
  },
  parameters: {
    docs: {
      description: {
        story: 'Successful generation with preview and download action.'
      }
    }
  }
};

export const Interactive: Story = {
  render: (args) => {
    const [prompt, setPrompt] = useState(args.prompt ?? '');
    const [modelId, setModelId] = useState(args.modelId ?? DEFAULT_IMAGE_GENERATION_MODEL_ID);
    const [previewUrl, setPreviewUrl] = useState<string | null>(args.previewUrl ?? null);
    const [previewMeta, setPreviewMeta] = useState(args.previewMeta ?? null);
    const [isGenerating, setIsGenerating] = useState(false);

    return (
      <ImageGenerationView
        {...args}
        prompt={prompt}
        modelId={modelId}
        isGenerating={isGenerating}
        previewUrl={previewUrl}
        previewMeta={previewMeta}
        onPromptChange={setPrompt}
        onModelIdChange={setModelId}
        onGenerate={() => {
          if (!prompt.trim()) {
            return;
          }

          setIsGenerating(true);
          window.setTimeout(() => {
            setPreviewUrl(mockGenerationPreviewUrl);
            setPreviewMeta({
              ...mockGenerationPreviewMeta,
              prompt: prompt.trim(),
              modelId
            });
            setIsGenerating(false);
          }, 900);
        }}
        onDownload={() => undefined}
      />
    );
  },
  parameters: {
    docs: {
      description: {
        story: 'Simulates generate flow without calling the API.'
      }
    }
  }
};

export const CatalogFromFixture: Story = {
  name: 'Catalog fixture reference',
  args: {
    models: mockGenerationCatalogConfigured.models,
    isProviderReady: mockGenerationCatalogConfigured.providers[0]?.configured ?? false
  },
  parameters: {
    docs: {
      description: {
        story: 'Uses the same catalog shape returned by GET /api/generation/models.'
      }
    }
  }
};
