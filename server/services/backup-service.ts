import { createReadStream } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import type { AppStore } from '../persistence/index.js';

export async function downloadBackup(store: AppStore) {
  const directory = await mkdtemp(join(tmpdir(), 'art-backup-'));
  const file = join(directory, 'art.sqlite');
  const cleanup = () => rm(directory, { recursive: true, force: true });
  try {
    await store.backup(file);
    const stream = createReadStream(file);
    stream.once('close', () => void cleanup().catch(console.error));
    return new Response(Readable.toWeb(stream) as ReadableStream<Uint8Array>, {
      headers: {
        'Content-Type': 'application/vnd.sqlite3',
        'Content-Disposition': 'attachment; filename="art.sqlite"',
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff'
      }
    });
  } catch (error) {
    await cleanup();
    throw error;
  }
}
