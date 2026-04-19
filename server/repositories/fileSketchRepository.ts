import { promises as fs } from 'node:fs';
import path from 'node:path';
import {
  buildDefaultScript,
  isSketchEditorMode,
  isSketchType,
  mergeSketchParams,
  normalizeSketchId,
  sortSketchesByUpdatedAt
} from '../../shared/sketch.js';
import type { SketchDocument, SketchParams, SketchType } from '../../shared/sketch.js';
import { ValidationError } from '../errors.js';

const sketchesDir = path.resolve(process.cwd(), 'sketches');

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function getSketchPath(id: string): string {
  return path.join(sketchesDir, `${id}.json`);
}

async function ensureSketchesDir(): Promise<void> {
  await fs.mkdir(sketchesDir, { recursive: true });
}

function coerceParams(type: SketchType, value: unknown): SketchParams {
  if (!isRecord(value)) {
    return mergeSketchParams(type);
  }

  return mergeSketchParams(type, value as Partial<SketchParams>);
}

function coerceString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function coerceEditorMode(value: unknown) {
  return isSketchEditorMode(value) ? value : 'form';
}

function coerceSketchDocument(value: unknown): SketchDocument {
  if (!isRecord(value)) {
    throw new ValidationError('Invalid sketch file.');
  }

  const typeValue = coerceString(value.type);

  if (!isSketchType(typeValue)) {
    throw new ValidationError('Invalid sketch type.');
  }

  const id = normalizeSketchId(coerceString(value.id));

  if (!id) {
    throw new ValidationError('Invalid sketch id.');
  }

  return {
    id,
    name: coerceString(value.name, id),
    description: coerceString(value.description),
    type: typeValue,
    editorMode: coerceEditorMode(value.editorMode),
    script: coerceString(value.script, buildDefaultScript(typeValue)),
    createdAt: coerceString(value.createdAt, new Date().toISOString()),
    updatedAt: coerceString(value.updatedAt, new Date().toISOString()),
    params: coerceParams(typeValue, value.params)
  };
}

export const fileSketchRepository = {
  async listSketches(): Promise<SketchDocument[]> {
    await ensureSketchesDir();
    const entries = await fs.readdir(sketchesDir, { withFileTypes: true });
    const sketchFiles = entries.filter((entry) => entry.isFile() && entry.name.endsWith('.json'));

    const sketches = await Promise.all(sketchFiles.map(async (entry) => {
      const raw = await fs.readFile(path.join(sketchesDir, entry.name), 'utf8');
      return coerceSketchDocument(JSON.parse(raw) as unknown);
    }));

    return sortSketchesByUpdatedAt(sketches);
  },

  async getSketch(id: string): Promise<SketchDocument | null> {
    try {
      const raw = await fs.readFile(getSketchPath(id), 'utf8');
      return coerceSketchDocument(JSON.parse(raw) as unknown);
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
