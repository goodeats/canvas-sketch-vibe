import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import {
  buildSketchInputFromTemplate,
  buildTemplateInputFromSketch,
  resolveTemplateDocumentForSketch
} from '../../shared/sketch.js';
import { getTemplateExampleById, type TemplateDocument } from '../../shared/templates/index.js';

let root: string;
let templateService: typeof import('./template-service.js').templateService;
let sketchService: typeof import('./sketch-service.js').sketchService;

// The file repositories resolve their directories at import time.
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'templates-'));
  vi.resetModules();
  vi.stubEnv('DATA_DIR', root);
  const cwd = vi.spyOn(process, 'cwd').mockReturnValue(root);
  try {
    ({ templateService } = await import('./template-service.js'));
    ({ sketchService } = await import('./sketch-service.js'));
  } finally {
    cwd.mockRestore();
  }
});

afterEach(async () => {
  vi.unstubAllEnvs();
  await rm(root, { recursive: true, force: true });
});

const savedFiles = () => readdir(join(root, 'templates', 'my')).catch(() => []);

function shape(id: string): TemplateDocument {
  const example = getTemplateExampleById(id);
  if (!example) throw new Error(`No starter named ${id}`);
  return structuredClone(example.document);
}

function withSides(document: TemplateDocument, sides: number): TemplateDocument {
  return { ...document, layers: document.layers.map((layer) => ({ ...layer, sides })) };
}

it('lists the starters before anything has been saved', async () => {
  const templates = await templateService.listTemplates();
  expect(templates.find((template) => template.id === 'hexagon')?.category).toBe('example');
  expect(await savedFiles()).toEqual([]);
});

it('creates a template that reloads from disk and lists ahead of the starters', async () => {
  const created = await templateService.createTemplate({
    name: '  Roof tile ',
    description: 'For the city set',
    document: shape('hexagon')
  });

  expect(created).toMatchObject({ id: 'roof-tile', name: 'Roof tile', category: 'user' });
  expect(await savedFiles()).toEqual(['roof-tile.json']);
  expect(await templateService.getTemplate('roof-tile')).toEqual(created);
  expect((await templateService.listTemplates())[0]?.id).toBe('roof-tile');
});

it('never gives a new template an id that another page or template already uses', async () => {
  const document = shape('hexagon');
  const ids = [];
  for (const name of ['New', 'Hexagon', 'Tile', 'Tile', '!!!']) {
    ids.push((await templateService.createTemplate({ name, document })).id);
  }
  expect(ids).toEqual(['new-2', 'hexagon-2', 'tile', 'tile-2', 'untitled-template']);
});

it('rejects a blank name and a malformed shape without writing a file', async () => {
  await expect(
    templateService.createTemplate({ name: '  ', document: shape('hexagon') })
  ).rejects.toMatchObject({ statusCode: 400, message: 'Template name is required.' });
  await expect(
    templateService.createTemplate({ name: 'Broken', document: { layers: [], activeLayerId: '' } })
  ).rejects.toMatchObject({ statusCode: 400 });
  expect(await savedFiles()).toEqual([]);
});

it('saves a user template in place', async () => {
  const created = await templateService.createTemplate({ name: 'Tile', document: shape('hexagon') });
  const document = withSides(created.document, 8);
  await templateService.updateTemplate('tile', { name: 'Big tile', description: 'Wider', document });

  expect(await templateService.getTemplate('tile')).toMatchObject({
    name: 'Big tile',
    description: 'Wider',
    createdAt: created.createdAt,
    document
  });
  expect(await savedFiles()).toEqual(['tile.json']);
});

it('saves edits to a starter as a new template and leaves the starter alone', async () => {
  const before = await templateService.getTemplate('hexagon');
  const document = withSides(shape('hexagon'), 9);

  const copy = await templateService.updateTemplate('hexagon', { name: before?.name, document });

  expect(copy).toMatchObject({ id: 'hexagon-copy', category: 'user', document });
  expect(await templateService.getTemplate('hexagon')).toEqual(before);
});

it('refuses to rename or delete a starter', async () => {
  await expect(templateService.renameTemplate('hexagon', { name: 'Mine' })).rejects.toMatchObject({
    statusCode: 400
  });
  await expect(templateService.deleteTemplate('hexagon')).rejects.toMatchObject({ statusCode: 400 });
  expect(await templateService.getTemplate('hexagon')).not.toBeNull();
});

it('duplicates into a separate template', async () => {
  await templateService.createTemplate({
    name: 'Tile',
    description: 'Original',
    document: shape('hexagon')
  });
  const copy = await templateService.duplicateTemplate('tile', { name: 'Tile Copy' });
  await templateService.updateTemplate('tile', { name: 'Tile', document: withSides(copy.document, 12) });

  expect(copy).toMatchObject({ id: 'tile-copy', description: 'Original' });
  expect((await templateService.getTemplate('tile-copy'))?.document).toEqual(copy.document);
});

it('moves the file when a rename changes the id', async () => {
  const created = await templateService.createTemplate({ name: 'Tile', document: shape('hexagon') });
  const renamed = await templateService.renameTemplate('tile', { name: 'Brick' });

  expect(renamed).toMatchObject({ id: 'brick', name: 'Brick', document: created.document });
  expect(await savedFiles()).toEqual(['brick.json']);
});

it('does not read or delete files outside the template folder', async () => {
  await templateService.createTemplate({ name: 'Tile', document: shape('hexagon') });
  const outside = join(root, 'templates', 'secret.json');
  const template = await templateService.getTemplate('tile');
  await writeFile(outside, JSON.stringify(template));

  expect(await templateService.getTemplate('../secret')).toBeNull();
  await expect(templateService.deleteTemplate('../secret')).rejects.toMatchObject({ statusCode: 404 });
  expect(await readdir(join(root, 'templates'))).toContain('secret.json');
});

it('keeps a sketch and the template it came from independent', async () => {
  const template = await templateService.createTemplate({ name: 'Tile', document: shape('five-point-star') });
  const { id } = await sketchService.createSketch(buildSketchInputFromTemplate(template));
  const drawn = async () => {
    const sketch = await sketchService.getSketch(id);
    return resolveTemplateDocumentForSketch(
      sketch?.params.templateExampleId,
      100,
      sketch?.params.templateDocument
    );
  };
  const before = await drawn();
  expect(before.layers[0]?.steps).toEqual(template.document.layers[0]?.steps);

  await templateService.updateTemplate('tile', { name: 'Tile', document: shape('hexagon') });
  expect(await drawn()).toEqual(before);
  await templateService.deleteTemplate('tile');
  expect(await drawn()).toEqual(before);
});

it('turns a sketch into a template that later sketch edits do not change', async () => {
  const sketch = await sketchService.createSketch({
    name: 'Night sky',
    type: 'triangleField',
    params: { templateExampleId: 'five-point-star', sizeFormat: 'pixel', sizeMin: 40, sizeMax: 80 }
  });
  const template = await templateService.createTemplate(buildTemplateInputFromSketch(sketch, 'Sky star'));

  expect(template.document.layers[0]).toMatchObject({
    size: 60,
    steps: shape('five-point-star').layers[0]?.steps
  });

  await sketchService.updateSketch(sketch.id, {
    ...sketch,
    params: { ...sketch.params, templateExampleId: 'hexagon' }
  });
  expect((await templateService.getTemplate('sky-star'))?.document).toEqual(template.document);
});
