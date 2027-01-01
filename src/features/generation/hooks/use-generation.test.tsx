import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, expect, it, vi } from 'vitest';
import { generationQueryKeys } from '../api/query-keys';
import {
  useDeletePromptLibraryItem,
  useGenerateImage,
  useGenerationCatalog,
  useGenerationCredits,
  usePromptLibrary,
  useUpdatePromptLibraryItem
} from './use-generation';

afterEach(() => vi.unstubAllGlobals());

function useRequests() {
  return {
    catalog: useGenerationCatalog(),
    credits: useGenerationCredits(),
    library: usePromptLibrary(),
    generate: useGenerateImage(),
    update: useUpdatePromptLibraryItem(),
    remove: useDeletePromptLibraryItem()
  };
}
function Capture({ receive }: { receive: (requests: ReturnType<typeof useRequests>) => void }) {
  receive(useRequests());
  return null;
}
function setup() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  client.setQueryData(generationQueryKeys.library(), { items: [] });
  let requests!: ReturnType<typeof useRequests>;
  renderToStaticMarkup(
    <QueryClientProvider client={client}>
      <Capture
        receive={(value) => {
          requests = value;
        }}
      />
    </QueryClientProvider>
  );
  return { client, ...requests };
}

it('loads separate catalog, credit and library responses', async () => {
  vi.stubGlobal('fetch', async (url: string) => Response.json({ url }));
  const { catalog, credits, library } = setup();
  expect((await catalog.refetch()).data).toEqual({ url: '/api/generation/models' });
  expect((await credits.refetch()).data).toEqual({ url: '/api/generation/credits' });
  expect((await library.refetch()).data).toEqual({ url: '/api/generation/library' });
});

it('refreshes the library after generating, starring and deleting images', async () => {
  const fetch = vi.fn(async () => Response.json({}));
  vi.stubGlobal('fetch', fetch);
  const { client, generate, update, remove } = setup();
  const input = { prompt: 'lake', modelId: 'demo' };
  const key = generationQueryKeys.library();
  await generate.mutateAsync(input);
  expect(fetch).toHaveBeenCalledWith(
    '/api/generation/images',
    expect.objectContaining({ method: 'POST', body: JSON.stringify(input) })
  );
  expect(client.getQueryState(key)?.isInvalidated).toBe(true);
  client.setQueryData(key, { items: [] });
  await update.mutateAsync({ id: 'a/b', input: { starred: true } });
  expect(fetch).toHaveBeenCalledWith(
    '/api/generation/library/a%2Fb',
    expect.objectContaining({ method: 'PATCH', body: '{"starred":true}' })
  );
  expect(client.getQueryState(key)?.isInvalidated).toBe(true);
  client.setQueryData(key, { items: [] });
  await remove.mutateAsync('a/b');
  expect(fetch).toHaveBeenCalledWith('/api/generation/library/a%2Fb', { method: 'DELETE' });
  expect(client.getQueryState(key)?.isInvalidated).toBe(true);
});

it('keeps cached prompts fresh when deletion fails', async () => {
  vi.stubGlobal('fetch', async () => Response.json({ message: 'Missing prompt' }, { status: 404 }));
  const { client, remove } = setup();
  await expect(remove.mutateAsync('missing')).rejects.toThrow('Missing prompt');
  expect(client.getQueryState(generationQueryKeys.library())?.isInvalidated).toBe(false);
});
