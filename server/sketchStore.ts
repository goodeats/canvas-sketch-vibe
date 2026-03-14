import { promises as fs } from 'node:fs';
import path from 'node:path';
import {
  buildDefaultScript,
  isSketchEditorMode,
  isSketchType,
  mergeSketchParams,
  normalizeSketchId,
  sortSketchesByUpdatedAt
} from '../shared/sketch.js';
import type {
  CreateSketchInput,
  DuplicateSketchInput,
  RenameSketchInput,
  SketchDocument,
  SketchParams,
  SketchType,
  UpdateSketchInput
} from '../shared/sketch.js';

const sketchesDir = path.resolve(process.cwd(), 'sketches');

async function ensureSketchesDir(): Promise<void> {
  await fs.mkdir(sketchesDir, { recursive: true });
}

function getSketchPath(id: string): string {
  return path.join(sketchesDir, `${id}.json`);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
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
    throw new Error('Invalid sketch file.');
  }

  const typeValue = coerceString(value.type);

  if (!isSketchType(typeValue)) {
    throw new Error('Invalid sketch type.');
  }

  const id = normalizeSketchId(coerceString(value.id));

  if (!id) {
    throw new Error('Invalid sketch id.');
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

async function writeSketch(sketch: SketchDocument): Promise<void> {
  await ensureSketchesDir();
  await fs.writeFile(getSketchPath(sketch.id), `${JSON.stringify(sketch, null, 2)}\n`, 'utf8');
}

export async function listSketches(): Promise<SketchDocument[]> {
  await ensureSketchesDir();
  const entries = await fs.readdir(sketchesDir, { withFileTypes: true });
  const sketchFiles = entries.filter((entry) => entry.isFile() && entry.name.endsWith('.json'));

  const sketches = await Promise.all(sketchFiles.map(async (entry) => {
    const raw = await fs.readFile(path.join(sketchesDir, entry.name), 'utf8');
    return coerceSketchDocument(JSON.parse(raw) as unknown);
  }));

  return sortSketchesByUpdatedAt(sketches);
}

export async function getSketch(id: string): Promise<SketchDocument | null> {
  try {
    const raw = await fs.readFile(getSketchPath(id), 'utf8');
    return coerceSketchDocument(JSON.parse(raw) as unknown);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return null;
    }

    throw error;
  }
}

async function getUniqueSketchId(name: string, excludeId?: string): Promise<string> {
  const baseId = normalizeSketchId(name) || 'untitled-sketch';
  const existing = new Set(
    (await listSketches())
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

export async function createSketch(input: CreateSketchInput): Promise<SketchDocument> {
  if (!isSketchType(input.type)) {
    throw new Error('Sketch type is required.');
  }

  const name = input.name.trim();

  if (!name) {
    throw new Error('Sketch name is required.');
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

  await writeSketch(sketch);
  return sketch;
}

export async function updateSketch(id: string, input: UpdateSketchInput): Promise<SketchDocument> {
  const existing = await getSketch(id);

  if (!existing) {
    throw new Error('Sketch not found.');
  }

  if (!isSketchType(input.type)) {
    throw new Error('Sketch type is required.');
  }

  const name = input.name.trim();

  if (!name) {
    throw new Error('Sketch name is required.');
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

  await writeSketch(nextSketch);
  return nextSketch;
}

export async function renameSketch(id: string, input: RenameSketchInput): Promise<SketchDocument> {
  const existing = await getSketch(id);

  if (!existing) {
    throw new Error('Sketch not found.');
  }

  const name = input.name.trim();

  if (!name) {
    throw new Error('Sketch name is required.');
  }

  const renamed: SketchDocument = {
    ...existing,
    id: await getUniqueSketchId(name, existing.id),
    name,
    updatedAt: new Date().toISOString()
  };

  await writeSketch(renamed);
  if (renamed.id !== existing.id) {
    await fs.unlink(getSketchPath(existing.id));
  }
  return renamed;
}

export async function duplicateSketch(id: string, input: DuplicateSketchInput): Promise<SketchDocument> {
  const existing = await getSketch(id);

  if (!existing) {
    throw new Error('Sketch not found.');
  }

  const name = input.name.trim();

  if (!name) {
    throw new Error('Sketch name is required.');
  }

  const now = new Date().toISOString();
  const duplicate: SketchDocument = {
    ...existing,
    id: await getUniqueSketchId(name),
    name,
    createdAt: now,
    updatedAt: now
  };

  await writeSketch(duplicate);
  return duplicate;
}

export async function deleteSketch(id: string): Promise<void> {
  try {
    await fs.unlink(getSketchPath(id));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      throw new Error('Sketch not found.');
    }

    throw error;
  }
}
