import type { CreateTemplateInput, TemplateRecord } from '../templates/index.js';
import { resolveSizeRangeInPixels } from './size.js';
import { resolveTemplateDocumentForSketch, resolveTemplateExampleId } from './template-selection.js';
import type { CreateSketchInput, SketchDocument } from './types.js';

/** Bounds of the Size control on the template page. */
const TEMPLATE_SIZE_MIN = 8;
const TEMPLATE_SIZE_MAX = 400;

/**
 * The sketch gets its own copy of the shape, so later template edits and deletes cannot reach it.
 * Triangle sizes center on the template's size: the type's 2–5px default is too small to show a shape.
 */
export function buildSketchInputFromTemplate(
  template: Pick<TemplateRecord, 'id' | 'name' | 'document'>
): CreateSketchInput {
  const size = template.document.layers[0]!.size;

  return {
    name: `${template.name} sketch`,
    description: '',
    type: 'triangleField',
    params: {
      sizeFormat: 'pixel',
      sizeMin: size * 0.5,
      sizeMax: size * 1.5,
      templateExampleId: resolveTemplateExampleId(template.id),
      templateDocument: structuredClone(template.document)
    }
  };
}

/** Saves the sketch's shape at its mid-range triangle size. Color, layout and layers stay with the sketch. */
export function buildTemplateInputFromSketch(
  sketch: Pick<SketchDocument, 'params'>,
  name: string
): CreateTemplateInput {
  const { params } = sketch;
  const range = resolveSizeRangeInPixels(params);
  const size = Math.round((range.min + range.max) / 2);

  return {
    name,
    description: '',
    document: structuredClone(
      resolveTemplateDocumentForSketch(
        params.templateExampleId,
        Math.min(TEMPLATE_SIZE_MAX, Math.max(TEMPLATE_SIZE_MIN, size)),
        params.templateDocument
      )
    )
  };
}
