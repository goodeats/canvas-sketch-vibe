import { createHash, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { DEFAULT_DB_PATH } from '@canvas-sketch-vibe/triangle-core/store';

export const MCP_UPLOAD_MAX_BYTES = 32 * 1024 * 1024;
export const MCP_GIF_CONTENT_TYPE = 'image/gif';

export interface McpUploadRecord {
  id: string;
  contentType: typeof MCP_GIF_CONTENT_TYPE;
  byteLength: number;
  createdAt: string;
}

export interface McpGifArtifactRecord {
  id: string;
  contentType: typeof MCP_GIF_CONTENT_TYPE;
  byteLength: number;
  access?: 'roll';
  frameCount: number;
  rollId?: string;
  createdAt: string;
}

export interface McpArtifactStore {
  putUpload(bytes: Buffer): McpUploadRecord;
  getUpload(id: string): { record: McpUploadRecord; bytes: Buffer } | undefined;
  consumeUpload(id: string): { record: McpUploadRecord; bytes: Buffer } | undefined;
  getWebp(
    id: string
  ):
    | { record: Omit<McpGifArtifactRecord, 'contentType'> & { contentType: 'image/webp' }; bytes: Buffer }
    | undefined;
  putGif(bytes: Buffer, meta: { frameCount: number; rollId?: string; webp?: Buffer }): McpGifArtifactRecord;
  gifForRoll(rollId: string): string | undefined;
  getGif(id: string): { record: McpGifArtifactRecord; bytes: Buffer } | undefined;
  rootDir: string;
}

function newId(prefix: string): string {
  return `${prefix}_${randomBytes(12).toString('hex')}`;
}

function artifactRoot(dbPath: string): string {
  if (dbPath === ':memory:') {
    return join(
      '/tmp',
      `mcp-artifacts-${createHash('sha256').update(String(process.pid)).digest('hex').slice(0, 12)}`
    );
  }
  return join(dirname(resolve(dbPath)), 'mcp-artifacts');
}

function writeAtomic(path: string, bytes: Buffer): void {
  const temp = `${path}.${process.pid}.partial`;
  writeFileSync(temp, bytes);
  renameSync(temp, path);
}

/**
 * Filesystem store for MCP GIF uploads and retile results.
 * Lives next to `art.sqlite` so Fly volume backups keep the shareable GIFs.
 */
export function createMcpArtifactStore(
  dbPath = process.env.ART_DB_PATH ?? DEFAULT_DB_PATH
): McpArtifactStore {
  const rootDir = artifactRoot(dbPath);
  const uploadsDir = join(rootDir, 'uploads');
  const gifsDir = join(rootDir, 'gifs');
  mkdirSync(uploadsDir, { recursive: true });
  mkdirSync(gifsDir, { recursive: true });

  function uploadPaths(id: string) {
    return {
      meta: join(uploadsDir, `${id}.json`),
      bin: join(uploadsDir, `${id}.gif`)
    };
  }

  function gifPaths(id: string) {
    return {
      meta: join(gifsDir, `${id}.json`),
      webp: join(gifsDir, `${id}.webp`),
      bin: join(gifsDir, `${id}.gif`)
    };
  }

  function readUpload(id: string): { record: McpUploadRecord; bytes: Buffer } | undefined {
    const paths = uploadPaths(id);
    if (!existsSync(paths.meta) || !existsSync(paths.bin)) return undefined;
    try {
      const record = JSON.parse(readFileSync(paths.meta, 'utf8')) as McpUploadRecord;
      if (record.id !== id || record.contentType !== MCP_GIF_CONTENT_TYPE) return undefined;
      const bytes = readFileSync(paths.bin);
      return { record, bytes };
    } catch {
      return undefined;
    }
  }

  // Include artifacts written before the roll index existed.
  const byRoll = new Map<string, string>();
  for (const file of readdirSync(gifsDir)) {
    if (!/^gif_[a-f0-9]+\.json$/.test(file)) continue;
    try {
      const record = JSON.parse(readFileSync(join(gifsDir, file), 'utf8')) as McpGifArtifactRecord;
      if (record.rollId && file === `${record.id}.json` && existsSync(gifPaths(record.id).bin))
        byRoll.set(record.rollId, record.id);
    } catch {
      /* Ignore incomplete metadata. */
    }
  }
  return {
    gifForRoll: (rollId) => byRoll.get(rollId),
    rootDir,
    putUpload(bytes) {
      if (bytes.byteLength === 0) throw new Error('triangle retile_gif: upload is empty');
      if (bytes.byteLength > MCP_UPLOAD_MAX_BYTES) {
        throw new Error(`triangle retile_gif: upload exceeds ${MCP_UPLOAD_MAX_BYTES} byte limit`);
      }
      const id = newId('upl');
      const record: McpUploadRecord = {
        id,
        contentType: MCP_GIF_CONTENT_TYPE,
        byteLength: bytes.byteLength,
        createdAt: new Date().toISOString()
      };
      const paths = uploadPaths(id);
      writeAtomic(paths.bin, bytes);
      writeAtomic(paths.meta, Buffer.from(`${JSON.stringify(record)}\n`, 'utf8'));
      return record;
    },
    getUpload(id) {
      return readUpload(id);
    },
    consumeUpload(id) {
      const found = readUpload(id);
      if (!found) return undefined;
      const paths = uploadPaths(id);
      rmSync(paths.bin, { force: true });
      rmSync(paths.meta, { force: true });
      return found;
    },
    putGif(bytes, meta) {
      if (bytes.byteLength === 0) throw new Error('triangle retile_gif: GIF artifact is empty');
      const id = newId('gif');
      const record: McpGifArtifactRecord = {
        id,
        contentType: MCP_GIF_CONTENT_TYPE,
        byteLength: bytes.byteLength,
        access: 'roll',
        frameCount: meta.frameCount,
        rollId: meta.rollId,
        createdAt: new Date().toISOString()
      };
      const paths = gifPaths(id);
      if (meta.webp) writeAtomic(paths.webp, meta.webp);
      writeAtomic(paths.bin, bytes);
      writeAtomic(paths.meta, Buffer.from(`${JSON.stringify(record)}\n`, 'utf8'));
      if (meta.rollId) byRoll.set(meta.rollId, id);
      return record;
    },
    getGif(id) {
      return readArtifact(id, 'bin');
    },
    getWebp(id) {
      const found = readArtifact(id, 'webp');
      if (!found) return undefined;
      return {
        bytes: found.bytes,
        record: { ...found.record, contentType: 'image/webp', byteLength: found.bytes.length }
      };
    }
  };
  function readArtifact(id: string, key: 'bin' | 'webp') {
    const paths = gifPaths(id);
    if (!existsSync(paths.meta) || !existsSync(paths[key])) return undefined;
    try {
      const record = JSON.parse(readFileSync(paths.meta, 'utf8')) as McpGifArtifactRecord;
      if (record.id !== id || record.contentType !== MCP_GIF_CONTENT_TYPE) return undefined;
      return { record, bytes: readFileSync(paths[key]) };
    } catch {
      return undefined;
    }
  }
}
