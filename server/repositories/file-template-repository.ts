import { promises as fs } from 'node:fs';
import path from 'node:path';
import { normalizeSketchId } from '../../shared/sketch.js';
import { parseTemplateFile, TEMPLATE_MY_DIR, type TemplateFile } from '../../shared/templates/index.js';
import { ValidationError } from '../errors.js';

// Hosted, DATA_DIR is the persistent volume. The app directory is replaced on every deploy.
const myDir = path.resolve(process.env.DATA_DIR?.trim() || process.cwd(), 'templates', TEMPLATE_MY_DIR);

/** Ids come from URLs. Only a slug can name a file, so nothing outside `myDir` is reachable. */
function getTemplatePath(id: string): string | null {
  return id && normalizeSketchId(id) === id ? path.join(myDir, `${id}.json`) : null;
}

function isMissingFile(error: unknown): boolean {
  return (error as NodeJS.ErrnoException).code === 'ENOENT';
}

async function readTemplateFile(filePath: string): Promise<TemplateFile> {
  const raw = await fs.readFile(filePath, 'utf8');
  try {
    return { ...parseTemplateFile(JSON.parse(raw)), id: path.basename(filePath, '.json') };
  } catch {
    throw new ValidationError(`The template file ${path.basename(filePath)} is not valid.`);
  }
}

export const fileTemplateRepository = {
  async listTemplates(): Promise<TemplateFile[]> {
    let entries: string[];
    try {
      entries = await fs.readdir(myDir);
    } catch (error) {
      if (isMissingFile(error)) {
        return [];
      }
      throw error;
    }

    return Promise.all(
      entries
        .filter((entry) => entry.endsWith('.json'))
        .map((entry) => readTemplateFile(path.join(myDir, entry)))
    );
  },

  async getTemplate(id: string): Promise<TemplateFile | null> {
    const filePath = getTemplatePath(id);
    if (!filePath) {
      return null;
    }

    try {
      return await readTemplateFile(filePath);
    } catch (error) {
      if (isMissingFile(error)) {
        return null;
      }
      throw error;
    }
  },

  async writeTemplate(template: TemplateFile): Promise<TemplateFile> {
    const filePath = getTemplatePath(template.id);
    if (!filePath) {
      throw new ValidationError('Invalid template id.');
    }

    await fs.mkdir(myDir, { recursive: true });
    await fs.writeFile(filePath, `${JSON.stringify(template, null, 2)}\n`, 'utf8');
    return template;
  },

  async deleteTemplateFile(id: string): Promise<void> {
    const filePath = getTemplatePath(id);
    if (filePath) {
      await fs.unlink(filePath);
    }
  }
};
