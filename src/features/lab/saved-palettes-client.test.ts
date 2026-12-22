import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'vitest';
import {
  applyNamedPalette,
  canOverwritePalette,
  defaultApplyMode,
  listSavedPalettes,
  namedPaletteExists,
  overwriteNamedPalette,
  saveNamedPalette
} from './saved-palettes-client';

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe('saved-palettes-client', () => {
  it('defaults apply mode to unlinked copy', () => {
    assert.equal(defaultApplyMode(), 'copy');
  });

  it('offers overwrite only when a named source exists', () => {
    assert.equal(canOverwritePalette(null), false);
    assert.equal(canOverwritePalette({ id: '1', name: 'Ink', linked: false }), true);
  });

  it('lists saved palettes from /api/saved-designs', async () => {
    globalThis.fetch = async (input) => {
      assert.equal(String(input), '/api/saved-designs?kind=palette');
      return new Response(JSON.stringify({ designs: [{ id: 'p1', name: 'Ink', colors: ['#111111'] }] }), {
        status: 200,
        headers: { 'content-type': 'application/json' }
      });
    };
    const designs = await listSavedPalettes();
    assert.equal(designs[0]?.name, 'Ink');
  });

  it('saves a named palette with the layer colors', async () => {
    globalThis.fetch = async (input, init) => {
      assert.equal(String(input), '/api/saved-designs');
      assert.equal(init?.method, 'POST');
      const body = JSON.parse(String(init?.body)) as { name: string; colors: string[] };
      assert.deepEqual(body, { kind: 'palette', name: 'Sunset', colors: ['#e85d4c', '#f4a261'] });
      return new Response(
        JSON.stringify({
          design: {
            id: 'p2',
            kind: 'palette',
            name: 'Sunset',
            colors: body.colors,
            createdAt: 't',
            updatedAt: 't',
            linkCount: 0
          },
          created: true,
          propagated: []
        }),
        { status: 201, headers: { 'content-type': 'application/json' } }
      );
    };
    const saved = await saveNamedPalette({ name: 'Sunset', colors: ['#e85d4c', '#f4a261'] });
    assert.equal(saved.created, true);
    assert.equal(saved.design.name, 'Sunset');
  });

  it('overwrites explicitly with PATCH by id', async () => {
    globalThis.fetch = async (input, init) => {
      assert.equal(String(input), '/api/saved-designs/p1');
      assert.equal(init?.method, 'PATCH');
      const body = JSON.parse(String(init?.body)) as { colors: string[] };
      assert.deepEqual(body, { colors: ['#010203'] });
      return new Response(
        JSON.stringify({
          design: {
            id: 'p1',
            kind: 'palette',
            name: 'Sunset',
            colors: body.colors,
            createdAt: 't',
            updatedAt: 't',
            linkCount: 1
          },
          propagated: []
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    };
    const saved = await overwriteNamedPalette({ id: 'p1', colors: ['#010203'] });
    assert.deepEqual(saved.design.colors, ['#010203']);
  });

  it('applies with link mode through the apply endpoint', async () => {
    globalThis.fetch = async (input, init) => {
      assert.equal(String(input), '/api/saved-designs/p1/apply');
      assert.equal(init?.method, 'POST');
      const body = JSON.parse(String(init?.body)) as {
        recipe: string;
        layerIndex: number;
        mode: string;
      };
      assert.deepEqual(body, { recipe: 'field-notes', layerIndex: 0, mode: 'link' });
      return new Response(
        JSON.stringify({
          apply: {
            palette: {
              id: 'p1',
              kind: 'palette',
              name: 'Ink',
              colors: ['#111111', '#eeeeee'],
              createdAt: 't',
              updatedAt: 't',
              linkCount: 1
            },
            recipe: 'field-notes',
            recipeId: 'r1',
            layerIndex: 0,
            mode: 'link',
            revision: 2,
            engineVersion: '2.6.0',
            created: false,
            colors: ['#111111', '#eeeeee']
          }
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    };
    const applied = await applyNamedPalette({
      palette: 'p1',
      recipe: 'field-notes',
      layerIndex: 0,
      mode: 'link'
    });
    assert.equal(applied.mode, 'link');
    assert.deepEqual(applied.colors, ['#111111', '#eeeeee']);
  });

  it('surfaces API error messages', async () => {
    globalThis.fetch = async () =>
      new Response(JSON.stringify({ message: 'Name is required.' }), {
        status: 400,
        headers: { 'content-type': 'application/json' }
      });
    await assert.rejects(() => saveNamedPalette({ name: '', colors: ['#ffffff'] }), /Name is required/);
  });

  it('detects an existing named palette without treating 404 as failure', async () => {
    globalThis.fetch = async () => new Response(null, { status: 404 });
    assert.equal(await namedPaletteExists('Missing'), false);
    globalThis.fetch = async () =>
      new Response(
        JSON.stringify({
          design: {
            id: 'p1',
            kind: 'palette',
            name: 'Ink',
            colors: ['#111111'],
            createdAt: 't',
            updatedAt: 't',
            linkCount: 0
          }
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    assert.equal(await namedPaletteExists('Ink'), true);
  });
});
