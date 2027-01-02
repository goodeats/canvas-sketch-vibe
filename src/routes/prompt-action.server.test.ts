import assert from 'node:assert/strict';
import type { ActionFunctionArgs } from 'react-router';
import { describe, it } from 'vitest';
import { intentFormData } from '@/lib/intent-form';
import type { HostServices } from '../../app/load-context';
import { handlePromptAction } from './prompt-action.server';

function args(intent: string, payload: unknown, pathname = '/prompts/p1') {
  const context: HostServices = {
    sketchService: {
      listSketches: async () => [],
      getSketch: async () => null,
      createSketch: async () => ({ id: 'x' }) as never,
      updateSketch: async (id) => ({ id }) as never,
      deleteSketch: async () => undefined,
      duplicateSketch: async () => ({ id: 'x' }) as never,
      renameSketch: async () => ({ id: 'x' }) as never
    },
    templateService: {} as HostServices['templateService'],
    sketchAssetService: {
      uploadAsset: async () => ({}) as never,
      getAsset: async () => ({ buffer: Buffer.alloc(0), mimeType: 'image/png' }),
      deleteAsset: async () => undefined
    },
    imageGenerationService: {
      getCatalog: () => ({ models: [], providers: [] }),
      getCredits: async () => ({}) as never,
      listLibrary: async () => ({ items: [] }),
      getLibraryAsset: async () => ({ buffer: Buffer.alloc(0), mimeType: 'image/png' }),
      updateLibraryItem: async (id) => ({ id }) as never,
      deleteLibraryItem: async () => undefined,
      generateImage: async () => ({}) as never,
      importLibraryItemToSketch: async () => ({}) as never
    },
    batches: {} as HostServices['batches'],
    rollFeed: {} as HostServices['rollFeed'],
    artworks: {} as HostServices['artworks'],
    shares: {} as HostServices['shares'],
    collections: {} as HostServices['collections'],
    offers: {} as HostServices['offers'],
    publications: {} as HostServices['publications'],
    campaigns: {} as HostServices['campaigns'],
    landings: {} as HostServices['landings'],
    savedDesigns: {} as HostServices['savedDesigns']
  };

  return {
    request: new Request(`http://localhost${pathname}`, {
      method: 'POST',
      body: intentFormData(intent, payload)
    }),
    params: {},
    context,
    unstable_pattern: pathname
  } as unknown as ActionFunctionArgs;
}

describe('handlePromptAction', () => {
  it('updates a library item in place', async () => {
    const result = await handlePromptAction(args('update', { id: 'p1', input: { starred: true } }));
    assert.deepEqual(result, { ok: true });
  });

  it('redirects to the library when deleting the open prompt', async () => {
    const response = await handlePromptAction(args('delete', { id: 'p1' }, '/prompts/p1'));
    assert.ok(response instanceof Response);
    assert.equal(response.headers.get('Location'), '/prompts');
  });

  it('stays on the library when deleting from the list', async () => {
    const result = await handlePromptAction(args('delete', { id: 'p1' }, '/prompts'));
    assert.deepEqual(result, { ok: true });
  });
});
