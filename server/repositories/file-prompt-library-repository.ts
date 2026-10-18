import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import {
  buildDefaultPromptLibraryName,
  buildPromptLibraryFilename,
  dedupePromptLibraryFilename,
  type PromptLibraryItem,
  slugifyPromptLibraryName
} from '../../shared/generation/prompt-library.js';

const libraryRoot = path.resolve(process.cwd(), 'prompts');
const libraryFilePath = path.join(libraryRoot, 'library.json');
const assetsRoot = path.join(libraryRoot, 'assets');

interface PromptLibraryDocument {
  items: PromptLibraryItem[];
}

async function readLibraryDocument(): Promise<PromptLibraryDocument> {
  try {
    const raw = await fs.readFile(libraryFilePath, 'utf8');
    const parsed = JSON.parse(raw) as PromptLibraryDocument;
    return { items: Array.isArray(parsed.items) ? parsed.items : [] };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return { items: [] };
    }

    throw error;
  }
}

async function writeLibraryDocument(document: PromptLibraryDocument): Promise<void> {
  await fs.mkdir(libraryRoot, { recursive: true });
  await fs.writeFile(libraryFilePath, `${JSON.stringify(document, null, 2)}\n`, 'utf8');
}

function resolveAssetPath(filename: string): string {
  const base = path.basename(filename.trim());

  if (!base || base === '.' || base === '..') {
    throw new Error('Invalid prompt library asset filename.');
  }

  const filePath = path.join(assetsRoot, base);
  const relative = path.relative(assetsRoot, filePath);

  if (relative.startsWith('..') || path.isAbsolute(relative)) {
    throw new Error('Invalid prompt library asset path.');
  }

  return filePath;
}

export async function listPromptLibraryItems(): Promise<PromptLibraryItem[]> {
  const document = await readLibraryDocument();
  return [...document.items].sort(
    (left, right) => new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime()
  );
}

export async function getPromptLibraryItem(id: string): Promise<PromptLibraryItem | null> {
  const document = await readLibraryDocument();
  return document.items.find((item) => item.id === id) ?? null;
}

export async function createPromptLibraryItem(input: {
  prompt: string;
  modelId: string;
  providerId: PromptLibraryItem['providerId'];
  buffer: Buffer;
  mimeType: string;
  width: number;
  height: number;
}): Promise<PromptLibraryItem> {
  const document = await readLibraryDocument();
  const takenFilenames = new Set(document.items.map((item) => item.filename));
  const baseName = buildDefaultPromptLibraryName(input.prompt);
  const filename = dedupePromptLibraryFilename(
    buildPromptLibraryFilename(baseName, input.mimeType),
    takenFilenames
  );
  const now = new Date().toISOString();
  const item: PromptLibraryItem = {
    id: randomUUID(),
    name: baseName,
    slug: slugifyPromptLibraryName(baseName),
    prompt: input.prompt,
    modelId: input.modelId,
    providerId: input.providerId,
    starred: false,
    filename,
    width: input.width,
    height: input.height,
    mimeType: input.mimeType,
    sizeBytes: input.buffer.length,
    createdAt: now,
    updatedAt: now
  };

  await fs.mkdir(assetsRoot, { recursive: true });
  await fs.writeFile(resolveAssetPath(filename), input.buffer);
  document.items.unshift(item);
  await writeLibraryDocument(document);
  return item;
}

export async function updatePromptLibraryItem(
  id: string,
  patch: { name?: string; starred?: boolean }
): Promise<PromptLibraryItem> {
  const document = await readLibraryDocument();
  const index = document.items.findIndex((item) => item.id === id);

  if (index < 0) {
    throw new Error('Prompt library item not found.');
  }

  const current = document.items[index];
  let nextFilename = current.filename;

  if (patch.name !== undefined) {
    const slug = slugifyPromptLibraryName(patch.name);
    const targetFilename = buildPromptLibraryFilename(slug, current.mimeType);
    const takenFilenames = new Set(
      document.items.filter((item) => item.id !== id).map((item) => item.filename)
    );
    nextFilename = dedupePromptLibraryFilename(targetFilename, takenFilenames);

    if (nextFilename !== current.filename) {
      await fs.rename(resolveAssetPath(current.filename), resolveAssetPath(nextFilename));
    }

    current.name = slug;
    current.slug = slug;
    current.filename = nextFilename;
  }

  if (patch.starred !== undefined) {
    current.starred = patch.starred;
  }

  current.updatedAt = new Date().toISOString();
  document.items[index] = current;
  await writeLibraryDocument(document);
  return current;
}

export async function deletePromptLibraryItem(id: string): Promise<void> {
  const document = await readLibraryDocument();
  const index = document.items.findIndex((item) => item.id === id);

  if (index < 0) {
    throw new Error('Prompt library item not found.');
  }

  const [removed] = document.items.splice(index, 1);
  await writeLibraryDocument(document);

  try {
    await fs.unlink(resolveAssetPath(removed.filename));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
      throw error;
    }
  }
}

export async function readPromptLibraryAsset(filename: string): Promise<Buffer> {
  return fs.readFile(resolveAssetPath(filename));
}

export function resolvePromptLibraryAssetAbsolutePath(filename: string): string {
  return resolveAssetPath(filename);
}
