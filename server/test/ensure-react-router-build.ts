import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { closeSync, existsSync, mkdirSync, openSync, unlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const serverBuildPath = path.join(projectRoot, 'build', 'server', 'index.js');
const lockPath = path.join(
  tmpdir(),
  `canvas-sketch-vibe-rr-build-${createHash('sha1').update(projectRoot).digest('hex')}.lock`
);

/** Child env for `react-router build`: Vitest sets VITEST, which drops the RR Vite plugin. */
export function reactRouterBuildEnv(): NodeJS.ProcessEnv {
  const env = { ...process.env };
  delete env.VITEST;
  delete env.VITEST_WORKER_ID;
  delete env.VITEST_POOL_ID;
  return env;
}

/**
 * Ensure `build/server/index.js` exists for unit tests that mount the RR handler.
 * Safe across Vitest workers: one process builds, others wait on a lock file.
 */
export async function ensureReactRouterBuild(timeoutMs = 180_000): Promise<void> {
  if (existsSync(serverBuildPath)) return;

  mkdirSync(path.dirname(lockPath), { recursive: true });

  let lockFd: number | undefined;
  try {
    lockFd = openSync(lockPath, 'wx');
  } catch {
    const deadline = Date.now() + timeoutMs;
    while (!existsSync(serverBuildPath)) {
      if (Date.now() > deadline) {
        throw new Error(`Timed out waiting for ${serverBuildPath} (another Vitest worker building)`);
      }
      await sleep(250);
    }
    return;
  }

  try {
    if (!existsSync(serverBuildPath)) {
      execFileSync('npm', ['run', 'build'], {
        cwd: projectRoot,
        stdio: 'inherit',
        env: reactRouterBuildEnv()
      });
    }
    if (!existsSync(serverBuildPath)) {
      throw new Error(`npm run build finished but ${serverBuildPath} is missing`);
    }
  } finally {
    try {
      closeSync(lockFd);
    } catch {
      /* ignore */
    }
    try {
      unlinkSync(lockPath);
    } catch {
      /* ignore */
    }
  }
}

/** Vitest `globalSetup`: build once before workers so auth route tests do not race or time out. */
export default async function setup() {
  await ensureReactRouterBuild();
}
