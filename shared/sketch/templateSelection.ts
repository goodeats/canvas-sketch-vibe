import {
  DEFAULT_TRIANGLE_TEMPLATE_DOCUMENT,
  getTemplateExampleById,
  normalizeTemplateDocument,
  scaleTemplateDocumentLayers,
  TRIANGLE_TEMPLATE_EXAMPLES,
  type TemplateDocument
} from '../templates/index.js';

export const DEFAULT_TEMPLATE_EXAMPLE_ID = 'equilateral';

export function isTemplateExampleId(value: string): boolean {
  return TRIANGLE_TEMPLATE_EXAMPLES.some((example) => example.id === value);
}

export function resolveTemplateExampleId(value?: string): string {
  if (value && isTemplateExampleId(value)) {
    return value;
  }

  return DEFAULT_TEMPLATE_EXAMPLE_ID;
}

export function resolveTemplateDocumentForSketch(
  templateExampleId: string | undefined,
  triangleSize: number
): TemplateDocument {
  const example = getTemplateExampleById(resolveTemplateExampleId(templateExampleId));
  const base = normalizeTemplateDocument(example?.document ?? DEFAULT_TRIANGLE_TEMPLATE_DOCUMENT);

  return scaleTemplateDocumentLayers(base, triangleSize);
}
