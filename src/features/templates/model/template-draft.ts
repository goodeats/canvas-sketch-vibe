import {
  type CreateTemplateInput,
  normalizeTemplateDocument,
  type TemplateDocument
} from '@shared/templates';

export type TemplateDraft = CreateTemplateInput;

export function buildTemplateDraft(source: TemplateDraft): TemplateDraft {
  return {
    name: source.name,
    description: source.description,
    document: normalizeTemplateDocument(structuredClone(source.document))
  };
}

export function createEmptyTemplateDraft(blankDocument: TemplateDocument): TemplateDraft {
  return buildTemplateDraft({ name: 'Untitled template', description: '', document: blankDocument });
}

function editableContent({ name, description, document }: TemplateDraft): string {
  return JSON.stringify([name, description, document.layers]);
}

/** Choosing a different layer to edit changes `activeLayerId`, not the template. */
export function hasTemplateEdits(draft: TemplateDraft, saved: TemplateDraft): boolean {
  return editableContent(draft) !== editableContent(saved);
}
