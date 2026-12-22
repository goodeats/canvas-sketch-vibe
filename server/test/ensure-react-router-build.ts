import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  closeSync,
  existsSync,
  globSync,
  openSync,
  readFileSync,
  statSync,
  unlinkSync,
  writeFileSync
} from 'node:fs';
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

const stamp = path.join(projectRoot, 'build', 'server', '.route-test-inputs');

function fingerprint(): string {
  const hash = createHash('sha256');
  const inputs = globSync(
    [
      '{app,src,shared,server,public,docs/web,docs/guides}/**/*',
      'packages/*/src/**/*',
      'packages/*/package.json',
      'package*.json',
      'tsconfig*.json',
      'vite.config.ts',
      'react-router.config.ts'
    ],
    { cwd: projectRoot }
  );
  for (const name of inputs.sort()) {
    const file = path.join(projectRoot, name);
    if (!statSync(file).isFile()) continue;
    const bytes = readFileSync(file);
    hash.update(JSON.stringify([name, bytes.length])).update(bytes);
  }
  return hash.digest('hex');
}

/** Check freshness under the same lock as publication, even when the entry already exists. */
export async function ensureReactRouterBuild(timeoutMs = 180_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  let lockFd: number;
  while (true) {
    try {
      lockFd = openSync(lockPath, 'wx');
      break;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
      if (Date.now() >= deadline) {
        throw new Error(`Timed out waiting for ${serverBuildPath} (another Vitest worker building)`);
      }
      await sleep(250);
    }
  }

  try {
    const inputs = fingerprint();
    if (existsSync(stamp)) {
      if (existsSync(serverBuildPath) && readFileSync(stamp, 'utf8') === inputs) return;
      unlinkSync(stamp);
    }
    execFileSync('npm', ['run', 'build'], {
      cwd: projectRoot,
      stdio: 'inherit',
      env: reactRouterBuildEnv()
    });
    if (!existsSync(serverBuildPath)) {
      throw new Error(`npm run build finished but ${serverBuildPath} is missing`);
    }
    if (fingerprint() !== inputs) throw new Error('React Router inputs changed during build. Retry tests.');
    writeFileSync(stamp, inputs);
  } finally {
    closeSync(lockFd);
    unlinkSync(lockPath);
  }
}

/** Build before workers so route tests do not spend their timeout compiling. */
export default async function setup() {
  await ensureReactRouterBuild();
}
