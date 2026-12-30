import type { SketchDocument, SketchListItem } from '../../shared/sketch.js';
import {
  buildDefaultScript,
  mergeExportSettings,
  mergeSketchParams,
  normalizeSketchId,
  normalizeSketchLayers,
  parseCreateSketchInput,
  parseDuplicateSketchInput,
  parseRenameSketchInput,
  parseUpdateSketchInput
} from '../../shared/sketch.js';
import { NotFoundError, ValidationError } from '../errors.js';
import { fileSketchRepository } from '../repositories/file-sketch-repository.js';

async function getUniqueSketchId(name: string, excludeId?: string): Promise<string> {
  const baseId = normalizeSketchId(name) || 'untitled-sketch';
  const existing = new Set(
    (await fileSketchRepository.listSketches()).map((sketch) => sketch.id).filter((id) => id !== excludeId)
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
  listSketches(): Promise<SketchListItem[]> {
    return fileSketchRepository.listSketches();
  },

  getSketch(id: string): Promise<SketchListItem | null> {
    return fileSketchRepository.getSketch(id);
  },

  async createSketch(rawInput: unknown): Promise<SketchListItem> {
    let input;
    try {
      input = parseCreateSketchInput(rawInput);
    } catch (error) {
      throw new ValidationError(error instanceof Error ? error.message : 'Invalid create sketch input.');
    }

    const name = input.name.trim();

    const now = new Date().toISOString();
    const params = mergeSketchParams(input.type, input.params);
    const normalized = normalizeSketchLayers(input.type, params, input.layers, input.activeLayerId);

    const sketch: SketchDocument = {
      id: await getUniqueSketchId(name),
      name,
      description: input.description.trim(),
      type: input.type,
      editorMode: input.editorMode ?? 'form',
      script:
        typeof input.script === 'string' && input.script.trim()
          ? input.script
          : buildDefaultScript(input.type),
      createdAt: now,
      updatedAt: now,
      params: normalized.params,
      designRows: input.designRows,
      layers: normalized.layers,
      activeLayerId: normalized.activeLayerId,
      export: mergeExportSettings(input.export)
    };

    return fileSketchRepository.writeSketch(sketch, 'user');
  },

  async updateSketch(id: string, rawInput: unknown): Promise<SketchListItem> {
    let input;
    try {
      input = parseUpdateSketchInput(rawInput);
    } catch (error) {
      throw new ValidationError(error instanceof Error ? error.message : 'Invalid update sketch input.');
    }

    const existing = await fileSketchRepository.getSketch(id);

    if (!existing) {
      throw new NotFoundError('Sketch not found.');
    }
    const name = input.name.trim();

    const params = mergeSketchParams(input.type, input.params);
    const normalized = normalizeSketchLayers(input.type, params, input.layers, input.activeLayerId);

    const nextSketch: SketchDocument = {
      ...existing,
      name,
      description: input.description.trim(),
      type: input.type,
      editorMode: input.editorMode,
      script: input.script,
      updatedAt: new Date().toISOString(),
      params: normalized.params,
      designRows: input.designRows,
      layers: normalized.layers,
      activeLayerId: normalized.activeLayerId,
      export: mergeExportSettings(input.export ?? existing.export)
    };

    return fileSketchRepository.writeSketch(nextSketch, existing.category);
  },

  async renameSketch(id: string, rawInput: unknown): Promise<SketchListItem> {
    let input;
    try {
      input = parseRenameSketchInput(rawInput);
    } catch (error) {
      throw new ValidationError(error instanceof Error ? error.message : 'Invalid rename sketch input.');
    }

    const existing = await fileSketchRepository.getSketch(id);

    if (!existing) {
      throw new NotFoundError('Sketch not found.');
    }

    const name = input.name.trim();

    const renamed: SketchDocument = {
      ...existing,
      id: await getUniqueSketchId(name, existing.id),
      name,
      updatedAt: new Date().toISOString()
    };

    const saved = await fileSketchRepository.writeSketch(renamed, existing.category);
    if (saved.id !== existing.id) {
      await fileSketchRepository.deleteSketchFile(existing.id);
    }
    return saved;
  },

  async duplicateSketch(id: string, rawInput: unknown): Promise<SketchListItem> {
    let input;
    try {
      input = parseDuplicateSketchInput(rawInput);
    } catch (error) {
      throw new ValidationError(error instanceof Error ? error.message : 'Invalid duplicate sketch input.');
    }

    const existing = await fileSketchRepository.getSketch(id);

    if (!existing) {
      throw new NotFoundError('Sketch not found.');
    }

    const name = input.name.trim();

    const now = new Date().toISOString();
    const duplicate: SketchDocument = {
      ...existing,
      id: await getUniqueSketchId(name),
      name,
      createdAt: now,
      updatedAt: now
    };

    return fileSketchRepository.writeSketch(duplicate, 'user');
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
