import { promises as fs } from 'node:fs';
import path from 'node:path';
import {
  parsePersistedSketchDocument,
  SKETCH_EXAMPLES_DIR,
  SKETCH_MY_DIR,
  sortSketchesByUpdatedAt
} from '../../shared/sketch.js';
import type { SketchCategory, SketchDocument, SketchListItem } from '../../shared/sketch.js';
import { ValidationError } from '../errors.js';

const sketchesRoot = path.resolve(process.cwd(), 'sketches');
const examplesDir = path.join(sketchesRoot, SKETCH_EXAMPLES_DIR);
const myDir = path.join(sketchesRoot, SKETCH_MY_DIR);

function getSketchPath(category: SketchCategory, id: string): string {
  const directory = category === 'example' ? examplesDir : myDir;
  return path.join(directory, `${id}.json`);
}

async function ensureSketchDirs(): Promise<void> {
  await fs.mkdir(examplesDir, { recursive: true });
  await fs.mkdir(myDir, { recursive: true });
}

function parseSketchDocument(value: unknown): SketchDocument {
  try {
    return parsePersistedSketchDocument(value);
  } catch (error) {
    throw new ValidationError(error instanceof Error ? error.message : 'Invalid sketch file.');
  }
}

async function readSketchFile(
  filePath: string,
  category: SketchCategory
): Promise<SketchListItem> {
  const raw = await fs.readFile(filePath, 'utf8');
  return {
    ...parseSketchDocument(JSON.parse(raw) as unknown),
    category
  };
}

async function listSketchesInDir(
  directory: string,
  category: SketchCategory
): Promise<SketchListItem[]> {
  let entries;
  try {
    entries = await fs.readdir(directory, { withFileTypes: true });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return [];
    }

    throw error;
  }

  const sketchFiles = entries.filter((entry) => entry.isFile() && entry.name.endsWith('.json'));

  return Promise.all(
    sketchFiles.map((entry) => readSketchFile(path.join(directory, entry.name), category))
  );
}

export const fileSketchRepository = {
  async listSketches(): Promise<SketchListItem[]> {
    await ensureSketchDirs();

    const [examples, userSketches] = await Promise.all([
      listSketchesInDir(examplesDir, 'example'),
      listSketchesInDir(myDir, 'user')
    ]);

    const byId = new Map<string, SketchListItem>();
    for (const sketch of examples) {
      byId.set(sketch.id, sketch);
    }
    for (const sketch of userSketches) {
      byId.set(sketch.id, sketch);
    }

    return sortSketchesByUpdatedAt([...byId.values()]);
  },

  async resolveSketchLocation(id: string): Promise<{ filePath: string; category: SketchCategory } | null> {
    for (const category of ['user', 'example'] as const) {
      const filePath = getSketchPath(category, id);
      try {
        await fs.access(filePath);
        return { filePath, category };
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
          throw error;
        }
      }
    }

    return null;
  },

  async getSketch(id: string): Promise<SketchListItem | null> {
    const location = await this.resolveSketchLocation(id);
    if (!location) {
      return null;
    }

    return readSketchFile(location.filePath, location.category);
  },

  async writeSketch(sketch: SketchDocument, category: SketchCategory = 'user'): Promise<SketchListItem> {
    await ensureSketchDirs();
    const filePath = getSketchPath(category, sketch.id);
    await fs.writeFile(filePath, `${JSON.stringify(sketch, null, 2)}\n`, 'utf8');
    return { ...sketch, category };
  },

  async deleteSketchFile(id: string): Promise<void> {
    const location = await this.resolveSketchLocation(id);
    if (!location) {
      const error = new Error('Sketch not found.') as NodeJS.ErrnoException;
      error.code = 'ENOENT';
      throw error;
    }

    await fs.unlink(location.filePath);
  }
};
