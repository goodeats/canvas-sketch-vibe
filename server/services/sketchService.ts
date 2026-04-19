import {
  buildDefaultScript,
  isSketchEditorMode,
  isSketchType,
  mergeSketchParams,
  normalizeSketchId
} from '../../shared/sketch.js';
import type {
  CreateSketchInput,
  DuplicateSketchInput,
  RenameSketchInput,
  SketchDocument,
  UpdateSketchInput
} from '../../shared/sketch.js';
import { NotFoundError, ValidationError } from '../errors.js';
import { fileSketchRepository } from '../repositories/fileSketchRepository.js';

async function getUniqueSketchId(name: string, excludeId?: string): Promise<string> {
  const baseId = normalizeSketchId(name) || 'untitled-sketch';
  const existing = new Set(
    (await fileSketchRepository.listSketches())
      .map((sketch) => sketch.id)
      .filter((id) => id !== excludeId)
  );

  if (!existing.has(baseId)) {
    return baseId;
  }

  let suffix = 2;

  while (existing.has(`${baseId}-${suffix}`)) {
    suffix += 1;
  }

  return `${baseId}-${suffix}`;
}

export const sketchService = {
  listSketches() {
    return fileSketchRepository.listSketches();
  },

  getSketch(id: string) {
    return fileSketchRepository.getSketch(id);
  },

  async createSketch(input: CreateSketchInput): Promise<SketchDocument> {
    if (!isSketchType(input.type)) {
      throw new ValidationError('Sketch type is required.');
    }

    const name = input.name.trim();

    if (!name) {
      throw new ValidationError('Sketch name is required.');
    }

    const now = new Date().toISOString();
    const sketch: SketchDocument = {
      id: await getUniqueSketchId(name),
      name,
      description: input.description.trim(),
      type: input.type,
      editorMode: isSketchEditorMode(input.editorMode) ? input.editorMode : 'form',
      script: typeof input.script === 'string' && input.script.trim()
        ? input.script
        : buildDefaultScript(input.type),
      createdAt: now,
      updatedAt: now,
      params: mergeSketchParams(input.type, input.params)
    };

    await fileSketchRepository.writeSketch(sketch);
    return sketch;
  },

  async updateSketch(id: string, input: UpdateSketchInput): Promise<SketchDocument> {
    const existing = await fileSketchRepository.getSketch(id);

    if (!existing) {
      throw new NotFoundError('Sketch not found.');
    }

    if (!isSketchType(input.type)) {
      throw new ValidationError('Sketch type is required.');
    }

    const name = input.name.trim();

    if (!name) {
      throw new ValidationError('Sketch name is required.');
    }

    const nextSketch: SketchDocument = {
      ...existing,
      name,
      description: input.description.trim(),
      type: input.type,
      editorMode: input.editorMode,
      script: input.script,
      updatedAt: new Date().toISOString(),
      params: mergeSketchParams(input.type, input.params)
    };

    await fileSketchRepository.writeSketch(nextSketch);
    return nextSketch;
  },

  async renameSketch(id: string, input: RenameSketchInput): Promise<SketchDocument> {
    const existing = await fileSketchRepository.getSketch(id);

    if (!existing) {
      throw new NotFoundError('Sketch not found.');
    }

    const name = input.name.trim();

    if (!name) {
      throw new ValidationError('Sketch name is required.');
    }

    const renamed: SketchDocument = {
      ...existing,
      id: await getUniqueSketchId(name, existing.id),
      name,
      updatedAt: new Date().toISOString()
    };

    await fileSketchRepository.writeSketch(renamed);
    if (renamed.id !== existing.id) {
      await fileSketchRepository.deleteSketchFile(existing.id);
    }
    return renamed;
  },

  async duplicateSketch(id: string, input: DuplicateSketchInput): Promise<SketchDocument> {
    const existing = await fileSketchRepository.getSketch(id);

    if (!existing) {
      throw new NotFoundError('Sketch not found.');
    }

    const name = input.name.trim();

    if (!name) {
      throw new ValidationError('Sketch name is required.');
    }

    const now = new Date().toISOString();
    const duplicate: SketchDocument = {
      ...existing,
      id: await getUniqueSketchId(name),
      name,
      createdAt: now,
      updatedAt: now
    };

    await fileSketchRepository.writeSketch(duplicate);
    return duplicate;
  },

  async deleteSketch(id: string): Promise<void> {
    try {
      await fileSketchRepository.deleteSketchFile(id);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        throw new NotFoundError('Sketch not found.');
      }

      throw error;
    }
  }
};
