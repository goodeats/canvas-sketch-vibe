import assert from 'node:assert/strict';
import type { ActionFunctionArgs } from 'react-router';
import { data } from 'react-router';
import { describe, it } from 'vitest';
import { intentFormData } from '@/lib/intent-form';
import type { HostServices } from '../../app/load-context';
import { handleSketchAction } from './sketch-action.server';

const sketch = { id: 'field-v1', name: 'Field' };

function args(intent: string, payload?: unknown, sketchId?: string) {
  const context: HostServices = {
    sketchService: {
      listSketches: async () => [sketch as never],
      getSketch: async (id) => (id === sketch.id ? (sketch as never) : null),
      createSketch: async () => ({ id: 'created' }) as never,
      updateSketch: async (id) => ({ id }) as never,
      deleteSketch: async () => undefined,
      duplicateSketch: async () => ({ id: 'copy' }) as never,
      renameSketch: async () => ({ id: 'renamed' }) as never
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
    request: new Request('http://localhost/sketches/field-v1', {
      method: 'POST',
      body: intentFormData(intent, payload)
    }),
    params: { sketchId: sketchId ?? 'field-v1' },
    context,
    unstable_pattern: '/sketches/:sketchId'
  } as unknown as ActionFunctionArgs;
}

describe('handleSketchAction', () => {
  it('creates a sketch and redirects to it', async () => {
    const response = await handleSketchAction(args('create', { name: 'New' }));
    assert.ok(response instanceof Response);
    assert.equal(response.status, 302);
    assert.equal(response.headers.get('Location'), '/sketches/created');
  });

  it('saves in place', async () => {
    const result = await handleSketchAction(args('save', { name: 'Field' }), 'field-v1');
    assert.deepEqual(result, { ok: true, message: 'Sketch saved.' });
  });

  it('rejects save without a sketch id', async () => {
    const result = await handleSketchAction(args('save', { name: 'Field' }, ''), undefined);
    assert.ok(!(result instanceof Response));
    const body = 'data' in result ? result.data : result;
    assert.equal(body.ok, false);
  });

  it('redirects after delete to the remaining sketch', async () => {
    const response = await handleSketchAction(args('delete'), 'field-v1');
    assert.ok(response instanceof Response);
    assert.equal(response.headers.get('Location'), '/sketches/field-v1');
  });

  it('returns 400 for an unknown intent', async () => {
    const result = await handleSketchAction(args('explode'), 'field-v1');
    assert.deepEqual(result, data({ ok: false, message: 'Unknown intent: explode' }, { status: 400 }));
  });
});
