import { normalizeSketchId, sortSketchesByUpdatedAt } from '../../shared/sketch.js';
import {
  isExampleTemplate,
  listExampleTemplates,
  parseCreateTemplateInput,
  parseTemplateNameInput,
  parseUpdateTemplateInput,
  type TemplateFile,
  type TemplateRecord
} from '../../shared/templates/index.js';
import { NotFoundError, ValidationError } from '../errors.js';
import { fileTemplateRepository } from '../repositories/file-template-repository.js';

/** `/templates/new` is the create page, so a template with this id could never be opened. */
const RESERVED_TEMPLATE_IDS = ['new'];

function parseInput<T>(parse: (value: unknown) => T, rawInput: unknown): T {
  try {
    return parse(rawInput);
  } catch (error) {
    throw new ValidationError(error instanceof Error ? error.message : 'Invalid template.');
  }
}

function toUserRecord(file: TemplateFile): TemplateRecord {
  return { ...file, category: 'user' };
}

async function getUniqueTemplateId(name: string, excludeId?: string): Promise<string> {
  const baseId = normalizeSketchId(name) || 'untitled-template';
  const taken = new Set([
    ...RESERVED_TEMPLATE_IDS,
    ...(await templateService.listTemplates()).map((template) => template.id).filter((id) => id !== excludeId)
  ]);

  if (!taken.has(baseId)) {
    return baseId;
  }

  let suffix = 2;
  while (taken.has(`${baseId}-${suffix}`)) {
    suffix += 1;
  }
  return `${baseId}-${suffix}`;
}

async function requireTemplate(id: string): Promise<TemplateRecord> {
  const template = await templateService.getTemplate(id);
  if (!template) {
    throw new NotFoundError('Template not found.');
  }
  return template;
}

async function requireUserTemplate(id: string, action: string): Promise<TemplateFile> {
  const { category, ...file } = await requireTemplate(id);
  if (isExampleTemplate({ category })) {
    throw new ValidationError(`Starter templates can't be ${action}. Duplicate one to make your own.`);
  }
  return file;
}

async function writeNewTemplate(
  content: Pick<TemplateFile, 'name' | 'description' | 'document'>
): Promise<TemplateRecord> {
  const now = new Date().toISOString();
  return toUserRecord(
    await fileTemplateRepository.writeTemplate({
      id: await getUniqueTemplateId(content.name),
      name: content.name,
      description: content.description,
      createdAt: now,
      updatedAt: now,
      document: content.document
    })
  );
}

export const templateService = {
  /** User templates first, newest edit first, then the built-ins in their shipped order. */
  async listTemplates(): Promise<TemplateRecord[]> {
    const examples = listExampleTemplates();
    const exampleIds = new Set(examples.map((example) => example.id));
    const files = (await fileTemplateRepository.listTemplates()).filter((file) => !exampleIds.has(file.id));
    return [...sortSketchesByUpdatedAt(files).map(toUserRecord), ...examples];
  },

  async getTemplate(id: string): Promise<TemplateRecord | null> {
    const example = listExampleTemplates().find((entry) => entry.id === id);
    if (example) {
      return example;
    }

    const file = await fileTemplateRepository.getTemplate(id);
    return file ? toUserRecord(file) : null;
  },

  async createTemplate(rawInput: unknown): Promise<TemplateRecord> {
    return writeNewTemplate(parseInput(parseCreateTemplateInput, rawInput));
  },

  /** Saving a built-in never changes it. The edit becomes a new user template with its own id. */
  async updateTemplate(id: string, rawInput: unknown): Promise<TemplateRecord> {
    const input = parseInput(parseUpdateTemplateInput, rawInput);
    const { category, ...existing } = await requireTemplate(id);

    if (isExampleTemplate({ category })) {
      return writeNewTemplate({
        ...input,
        name: input.name === existing.name ? `${existing.name} Copy` : input.name
      });
    }

    return toUserRecord(
      await fileTemplateRepository.writeTemplate({
        ...existing,
        ...input,
        updatedAt: new Date().toISOString()
      })
    );
  },

  async duplicateTemplate(id: string, rawInput: unknown): Promise<TemplateRecord> {
    const { name } = parseInput(parseTemplateNameInput, rawInput);
    const source = await requireTemplate(id);
    return writeNewTemplate({ ...source, name });
  },

  async renameTemplate(id: string, rawInput: unknown): Promise<TemplateRecord> {
    const { name } = parseInput(parseTemplateNameInput, rawInput);
    const existing = await requireUserTemplate(id, 'renamed');
    const renamed = await fileTemplateRepository.writeTemplate({
      ...existing,
      id: await getUniqueTemplateId(name, existing.id),
      name,
      updatedAt: new Date().toISOString()
    });
    if (renamed.id !== existing.id) {
      await fileTemplateRepository.deleteTemplateFile(existing.id);
    }
    return toUserRecord(renamed);
  },

  async deleteTemplate(id: string): Promise<void> {
    await requireUserTemplate(id, 'deleted');
    await fileTemplateRepository.deleteTemplateFile(id);
  }
};
