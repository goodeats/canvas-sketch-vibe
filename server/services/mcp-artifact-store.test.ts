import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { createMcpArtifactStore, MCP_UPLOAD_MAX_BYTES } from './mcp-artifact-store.js';

const dirs: string[] = [];

afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe('mcp artifact store', () => {
  it('stores uploads and GIF artifacts under the db directory', () => {
    const root = mkdtempSync(join(tmpdir(), 'mcp-artifacts-'));
    dirs.push(root);
    const dbPath = join(root, 'art.sqlite');
    const store = createMcpArtifactStore(dbPath);

    const upload = store.putUpload(Buffer.from('GIF89a-upload'));
    expect(upload.id.startsWith('upl_')).toBe(true);
    expect(store.getUpload(upload.id)?.bytes.toString('utf8')).toBe('GIF89a-upload');

    const consumed = store.consumeUpload(upload.id);
    expect(consumed?.bytes.toString('utf8')).toBe('GIF89a-upload');
    expect(store.getUpload(upload.id)).toBeUndefined();

    const gif = store.putGif(Buffer.from('GIF89a-result'), { frameCount: 2, rollId: 'roll_1' });
    expect(gif.id.startsWith('gif_')).toBe(true);
    expect(store.getGif(gif.id)?.record.rollId).toBe('roll_1');
    expect(store.getGif(gif.id)?.bytes.toString('utf8')).toBe('GIF89a-result');
  });

  it('rejects oversized uploads', () => {
    const root = mkdtempSync(join(tmpdir(), 'mcp-artifacts-'));
    dirs.push(root);
    const store = createMcpArtifactStore(join(root, 'art.sqlite'));
    expect(() => store.putUpload(Buffer.alloc(MCP_UPLOAD_MAX_BYTES + 1))).toThrow(/exceeds/);
  });
});
