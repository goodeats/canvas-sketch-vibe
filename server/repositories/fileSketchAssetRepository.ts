import fs from 'node:fs/promises';
import path from 'node:path';
import { normalizeSketchId } from '../../shared/sketch.js';

const assetsRoot = path.resolve(process.cwd(), 'sketches', 'assets');

function sanitizeFilename(filename: string): string {
  const base = path.basename(filename.trim());

  if (!base || base === '.' || base === '..') {
    throw new Error('Invalid asset filename.');
  }

  return base;
}

function resolveAssetFilePath(sketchId: string, filename: string): string {
  const safeSketchId = normalizeSketchId(sketchId);
  const safeFilename = sanitizeFilename(filename);

  if (!safeSketchId) {
    throw new Error('Invalid sketch id.');
  }

  const directory = path.join(assetsRoot, safeSketchId);
  const filePath = path.join(directory, safeFilename);
  const relative = path.relative(directory, filePath);

  if (relative.startsWith('..') || path.isAbsolute(relative)) {
    throw new Error('Invalid asset path.');
  }

  return filePath;
}

export function buildSketchAssetRelativePath(sketchId: string, filename: string): string {
  const safeSketchId = normalizeSketchId(sketchId);
  return `${safeSketchId}/${sanitizeFilename(filename)}`;
}

export async function writeSketchAsset(
  sketchId: string,
  filename: string,
  buffer: Buffer
): Promise<string> {
  const filePath = resolveAssetFilePath(sketchId, filename);
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, buffer);
  return buildSketchAssetRelativePath(sketchId, filename);
}

export async function readSketchAsset(sketchId: string, filename: string): Promise<Buffer> {
  return fs.readFile(resolveAssetFilePath(sketchId, filename));
}

export async function deleteSketchAsset(sketchId: string, filename: string): Promise<void> {
  await fs.unlink(resolveAssetFilePath(sketchId, filename));
}

export function resolveSketchAssetAbsolutePath(sketchId: string, filename: string): string {
  return resolveAssetFilePath(sketchId, filename);
}
