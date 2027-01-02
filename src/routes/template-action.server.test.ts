import type { SketchListItem } from '@shared/sketch';
import { getDefaultSketchParams } from '@shared/sketch';
import type { TemplateRecord } from '@shared/templates';
import { listExampleTemplates } from '@shared/templates';
import type { ActionFunctionArgs } from 'react-router';
import { expect, it, vi } from 'vitest';
import { intentFormData } from '@/lib/intent-form';
import { handleSketchAction } from './sketch-action.server';
import { handleTemplateAction } from './template-action.server';

const starter = listExampleTemplates().find((template) => template.id === 'hexagon')!;
const sketch = {
  id: 'night-sky',
  name: 'Night sky',
  params: { ...getDefaultSketchParams('triangleField'), templateExampleId: 'hexagon' }
} as SketchListItem;

function setup(intent: string, payload?: unknown) {
  const templateService = {
    getTemplate: vi.fn(async (id: string) => (id === starter.id ? starter : null)),
    createTemplate: vi.fn(async (_input: unknown) => ({ id: 'created' }) as TemplateRecord),
    updateTemplate: vi.fn(async (id: string) => ({ id: id === starter.id ? 'hexagon-copy' : id }))
  };
  const sketchService = {
    getSketch: vi.fn(async (id: string) => (id === sketch.id ? sketch : null)),
    createSketch: vi.fn(async (_input: unknown) => ({ id: 'new-sketch' }))
  };
  const args = {
    request: new Request('http://localhost/templates', {
      method: 'POST',
      body: intentFormData(intent, payload)
    }),
    params: {},
    context: { templateService, sketchService }
  } as unknown as ActionFunctionArgs;
  return { args, templateService, sketchService };
}

function location(result: unknown) {
  return result instanceof Response ? result.headers.get('Location') : null;
}

it('opens the new copy after saving a starter, and stays put after saving your own', async () => {
  expect(location(await handleTemplateAction(setup('save').args, 'hexagon'))).toBe('/templates/hexagon-copy');
  expect(await handleTemplateAction(setup('save').args, 'tile')).toEqual({
    ok: true,
    message: 'Template saved.'
  });
});

it('starts a sketch that carries the shape and opens it in the sketch editor', async () => {
  const { args, sketchService } = setup('start-sketch');
  expect(location(await handleTemplateAction(args, 'hexagon'))).toBe('/sketches/new-sketch');
  expect(sketchService.createSketch.mock.calls[0]?.[0]).toMatchObject({
    name: 'Hexagon sketch',
    params: { templateDocument: starter.document }
  });
});

it.each([
  [
    'the templates page',
    () => setup('save-from-sketch', { sketchId: 'night-sky', name: 'Sky' }),
    (args: ActionFunctionArgs) => handleTemplateAction(args)
  ],
  [
    'the sketch editor',
    () => setup('save-as-template', { name: 'Sky' }),
    (args: ActionFunctionArgs) => handleSketchAction(args, 'night-sky')
  ]
])('saves a sketch as a template from %s', async (_from, build, run) => {
  const { args, templateService } = build();
  expect(location(await run(args))).toBe('/templates/created');
  const input = templateService.createTemplate.mock.calls[0]?.[0] as TemplateRecord;
  expect(input.name).toBe('Sky');
  expect(input.document.layers[0]?.steps).toEqual(starter.document.layers[0]?.steps);
});

it.each([
  ['start-sketch', undefined, 'gone', 404],
  ['save-from-sketch', { sketchId: 'gone', name: 'Sky' }, undefined, 404],
  ['save-from-sketch', { sketchId: 'night-sky', name: ' ' }, undefined, 400],
  ['save', {}, undefined, 400]
])('reports a failed %s without creating anything', async (intent, payload, templateId, status) => {
  const { args, templateService, sketchService } = setup(intent, payload);
  const result = await handleTemplateAction(args, templateId);
  expect(result).toMatchObject({ data: { ok: false }, init: { status } });
  expect(templateService.createTemplate).not.toHaveBeenCalled();
  expect(sketchService.createSketch).not.toHaveBeenCalled();
});
