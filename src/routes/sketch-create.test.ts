import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createDesignRow, parseCreateSketchInput } from '@shared/sketch';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { createEmptyDraft, toCreateSketchInput } from '@/features/sketches/model/sketch-draft';
import { ValidationError } from '../../server/errors';

let sketchService: typeof import('../../server/services/sketch-service').sketchService;
let root: string;

beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), 'sketch-create-'));
  // The file repository resolves its storage directory at import time.
  const cwd = vi.spyOn(process, 'cwd').mockReturnValue(root);
  try {
    ({ sketchService } = await import('../../server/services/sketch-service'));
  } finally {
    cwd.mockRestore();
  }
});

afterAll(async () => rm(root, { recursive: true, force: true }));

it('preserves draft layers, design rows and selection on create and reload', async () => {
  const draft = createEmptyDraft();
  draft.name = 'Landscape';
  draft.layers = ['Sky', 'Hills', 'Trees'].map((name, index) => ({
    id: name.toLowerCase(),
    name,
    visible: true,
    params: { triangleCount: 100 + index, opacityMin: 0.1, opacityMax: 0.5 + index / 10 }
  }));
  draft.activeLayerId = 'hills';
  draft.designRows = { fill: [createDesignRow({ fillBasis: 'defined', fillColor: '#ff00ff' }, true)] };
  const created = await sketchService.createSketch(toCreateSketchInput(draft));
  const reloaded = await sketchService.getSketch(created.id);
  for (const sketch of [created, reloaded]) {
    expect(sketch).toMatchObject({
      layers: draft.layers,
      designRows: draft.designRows,
      activeLayerId: 'hills'
    });
  }
});

const legacy = { name: 'Legacy', type: 'triangleField' };

it('accepts legacy input and selects the default layer', async () => {
  const created = await sketchService.createSketch(parseCreateSketchInput(legacy));
  expect(created.layers).toMatchObject([{ name: 'Layer 1' }]);
  expect(created.activeLayerId).toBe(created.layers?.[0].id);
});

it('rejects invalid layers instead of silently replacing them', async () => {
  await expect(sketchService.createSketch({ ...legacy, layers: [] })).rejects.toThrow(ValidationError);
});
