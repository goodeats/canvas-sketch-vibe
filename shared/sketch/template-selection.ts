import {
  DEFAULT_TRIANGLE_TEMPLATE_DOCUMENT,
  getTemplateExampleById,
  normalizeTemplateDocument,
  scaleTemplateDocumentLayers,
  type TemplateDocument,
  TRIANGLE_TEMPLATE_EXAMPLES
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

/** A sketch's own `templateDocument` copy wins over the built-in named by `templateExampleId`. */
export function resolveTemplateDocumentForSketch(
  templateExampleId: string | undefined,
  triangleSize: number,
  templateDocument?: TemplateDocument
): TemplateDocument {
  const source =
    templateDocument ?? getTemplateExampleById(resolveTemplateExampleId(templateExampleId))?.document;
  const base = normalizeTemplateDocument(source ?? DEFAULT_TRIANGLE_TEMPLATE_DOCUMENT);

  return scaleTemplateDocumentLayers(base, triangleSize);
}
