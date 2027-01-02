import { TRIANGLE_TEMPLATE_EXAMPLES } from './constants.js';
import type { TemplateRecord } from './types.js';

export const TEMPLATE_MY_DIR = 'my';

/** Built-ins have no file, so they carry a fixed timestamp. */
const EXAMPLE_TIMESTAMP = new Date(0).toISOString();

export function isExampleTemplate(template: Pick<TemplateRecord, 'category'>): boolean {
  return template.category === 'example';
}

/** Fresh copies, so callers can never write through to the built-in constants. */
export function listExampleTemplates(): TemplateRecord[] {
  return TRIANGLE_TEMPLATE_EXAMPLES.map((example) => ({
    ...structuredClone(example),
    createdAt: EXAMPLE_TIMESTAMP,
    updatedAt: EXAMPLE_TIMESTAMP,
    category: 'example'
  }));
}
