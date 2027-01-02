import { createHash } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { access, mkdir, readFile, rename, unlink } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';

/**
 * rembg's U²-NetP checkpoint (Apache-2.0; see models/README.md).
 * https://github.com/danielgatis/rembg/releases/tag/v0.0.0
 */
export const U2NETP_MODEL_URL = 'https://github.com/danielgatis/rembg/releases/download/v0.0.0/u2netp.onnx';
export const U2NETP_MODEL_SHA256 = '309c8469258dda742793dce0ebea8e6dd393174f89934733ecc8b14c76f4ddd8';
export const U2NETP_MODEL_BYTES = 4_574_861;
export const U2NETP_INPUT_SIZE = 320;

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '../..');

export function defaultU2netpModelPath(env: NodeJS.ProcessEnv = process.env): string {
  if (env.U2NETP_MODEL_PATH && env.U2NETP_MODEL_PATH.trim()) return env.U2NETP_MODEL_PATH.trim();
  const dataDir = env.DATA_DIR?.trim();
  if (dataDir) return join(dataDir, 'models', 'u2netp.onnx');
  return join(repoRoot, 'models', 'u2netp.onnx');
}

export async function sha256File(path: string): Promise<string> {
  const bytes = await readFile(path);
  return createHash('sha256').update(bytes).digest('hex');
}

export async function assertU2netpChecksum(path: string): Promise<void> {
  const digest = await sha256File(path);
  if (digest !== U2NETP_MODEL_SHA256) {
    throw new Error(
      `u2netp model checksum mismatch at ${path}: expected ${U2NETP_MODEL_SHA256}, got ${digest}`
    );
  }
}

async function pathExists(path: string): Promise<boolean> {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

/**
 * Ensure the U²-NetP ONNX weights are on disk with the pinned checksum.
 * Downloads once when missing.
 */
export async function ensureU2netpModel(
  options: { path?: string; fetchImpl?: typeof fetch; url?: string } = {}
): Promise<string> {
  const path = options.path ?? defaultU2netpModelPath();
  if (await pathExists(path)) {
    await assertU2netpChecksum(path);
    return path;
  }

  await mkdir(dirname(path), { recursive: true });
  const tmp = `${path}.download`;
  const fetchImpl = options.fetchImpl ?? fetch;
  const url = options.url ?? U2NETP_MODEL_URL;
  const response = await fetchImpl(url);
  if (!response.ok || !response.body) {
    throw new Error(`Failed to download u2netp model (${response.status} ${response.statusText})`);
  }

  try {
    await pipeline(Readable.fromWeb(response.body as never), createWriteStream(tmp));
    await assertU2netpChecksum(tmp);
    await rename(tmp, path);
  } catch (error) {
    await unlink(tmp).catch(() => undefined);
    throw error;
  }
  return path;
}
