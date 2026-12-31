import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, expect, it, vi } from 'vitest';
import { PromptGenerationPanel } from './prompt-generation-panel';
import { PromptLibraryGrid } from './prompt-library-grid';

afterEach(() => vi.unstubAllEnvs());

function renderPanel(ready: boolean, loading = false) {
  return renderToStaticMarkup(
    <PromptGenerationPanel
      prompt="A blue sky"
      models={[]}
      modelId=""
      isProviderReady={ready}
      isCatalogLoading={loading}
      onGenerate={vi.fn()}
      onPromptChange={vi.fn()}
      onModelIdChange={vi.fn()}
    />
  );
}

it.each([true, false])('shows setup only in development (DEV=%s)', (dev) => {
  vi.stubEnv('DEV', dev);
  const unavailable = renderPanel(false);
  expect(unavailable).toContain('Image generation is unavailable right now.');
  expect(unavailable.includes('HF_TOKEN')).toBe(dev);
  expect(unavailable.includes('.env')).toBe(dev);
  expect(renderPanel(true)).not.toMatch(/unavailable|HF_TOKEN/);
  expect(renderPanel(false, true)).not.toMatch(/unavailable|HF_TOKEN/);
});

it('explains how to populate an empty library', () => {
  expect(renderToStaticMarkup(<PromptLibraryGrid items={[]} />)).toContain('Generated images appear here');
});
