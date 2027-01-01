import { DEFAULT_IMAGE_GENERATION_MODEL_ID } from '@shared/generation';
import type { Meta, StoryObj } from '@storybook/react';
import { useState } from 'react';
import { imageGenerationDecorator } from '../stories/decorators';
import {
  generationNoopHandlers,
  mockGenerationCatalogConfigured,
  mockGenerationCreditsAvailable,
  mockGenerationCreditsPermissionRequired,
  mockGenerationModels,
  mockGenerationPrompt
} from '../stories/fixtures';
import { PromptGenerationPanel } from './prompt-generation-panel';

const meta = {
  title: 'Generation/Prompt Generation Panel',
  component: PromptGenerationPanel,
  decorators: [imageGenerationDecorator],
  parameters: {
    a11y: { test: 'error' },
    layout: 'centered'
  },
  args: {
    prompt: '',
    modelId: DEFAULT_IMAGE_GENERATION_MODEL_ID,
    models: mockGenerationModels,
    isCatalogLoading: false,
    isProviderReady: true,
    isGenerating: false,
    onGenerate: generationNoopHandlers.onGenerate,
    onPromptChange: generationNoopHandlers.onPromptChange,
    onModelIdChange: generationNoopHandlers.onModelIdChange
  }
} satisfies Meta<typeof PromptGenerationPanel>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = {
  name: 'Ready (empty prompt)'
};

export const WithPrompt: Story = {
  args: {
    prompt: mockGenerationPrompt
  }
};

export const ProviderNotConfigured: Story = {
  name: 'Image generation unavailable',
  args: {
    prompt: mockGenerationPrompt,
    isProviderReady: false
  }
};

export const Generating: Story = {
  args: {
    prompt: mockGenerationPrompt,
    isGenerating: true
  }
};

export const Interactive: Story = {
  render: (args) => {
    const [prompt, setPrompt] = useState(args.prompt ?? '');
    const [modelId, setModelId] = useState(args.modelId ?? DEFAULT_IMAGE_GENERATION_MODEL_ID);
    const [isGenerating, setIsGenerating] = useState(false);

    return (
      <div className="w-[280px]">
        <PromptGenerationPanel
          {...args}
          prompt={prompt}
          modelId={modelId}
          isGenerating={isGenerating}
          onPromptChange={setPrompt}
          onModelIdChange={setModelId}
          onGenerate={() => {
            setIsGenerating(true);
            window.setTimeout(() => setIsGenerating(false), 900);
          }}
        />
      </div>
    );
  }
};

export const WithCredits: Story = {
  name: 'With credits badge',
  args: {
    prompt: mockGenerationPrompt,
    credits: mockGenerationCreditsAvailable
  }
};

export const CreditsPermissionRequired: Story = {
  name: 'Credits permission required',
  args: {
    prompt: mockGenerationPrompt,
    credits: mockGenerationCreditsPermissionRequired
  }
};

export const CatalogFromFixture: Story = {
  name: 'Catalog fixture reference',
  args: {
    models: mockGenerationCatalogConfigured.models,
    isProviderReady: mockGenerationCatalogConfigured.providers[0]?.configured ?? false
  }
};
export const LoadingCatalog: Story = {
  args: { isCatalogLoading: true, isProviderReady: false }
};
