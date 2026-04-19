import { promises as fs } from 'node:fs';
import path from 'node:path';
import { parsePersistedSketchDocument, sortSketchesByUpdatedAt } from '../../shared/sketch.js';
import type { SketchDocument } from '../../shared/sketch.js';
import { ValidationError } from '../errors.js';

const sketchesDir = path.resolve(process.cwd(), 'sketches');

function getSketchPath(id: string): string {
  return path.join(sketchesDir, `${id}.json`);
}

async function ensureSketchesDir(): Promise<void> {
  await fs.mkdir(sketchesDir, { recursive: true });
}

function parseSketchDocument(value: unknown): SketchDocument {
  try {
    return parsePersistedSketchDocument(value);
  } catch (error) {
    throw new ValidationError(error instanceof Error ? error.message : 'Invalid sketch file.');
  }
}

export const fileSketchRepository = {
  async listSketches(): Promise<SketchDocument[]> {
    await ensureSketchesDir();
    const entries = await fs.readdir(sketchesDir, { withFileTypes: true });
    const sketchFiles = entries.filter((entry) => entry.isFile() && entry.name.endsWith('.json'));

    const sketches = await Promise.all(sketchFiles.map(async (entry) => {
      const raw = await fs.readFile(path.join(sketchesDir, entry.name), 'utf8');
      return parseSketchDocument(JSON.parse(raw) as unknown);
    }));

    return sortSketchesByUpdatedAt(sketches);
  },

  async getSketch(id: string): Promise<SketchDocument | null> {
    try {
      const raw = await fs.readFile(getSketchPath(id), 'utf8');
      return parseSketchDocument(JSON.parse(raw) as unknown);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        return null;
      }

      throw error;
    }
  },

  async writeSketch(sketch: SketchDocument): Promise<void> {
    await ensureSketchesDir();
    await fs.writeFile(getSketchPath(sketch.id), `${JSON.stringify(sketch, null, 2)}\n`, 'utf8');
  },

  async deleteSketchFile(id: string): Promise<void> {
    await fs.unlink(getSketchPath(id));
  }
};
