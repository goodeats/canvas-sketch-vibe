import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { classifyLockfileUpdate } from './classify-lockfile-update.js';

const lock = (versions) => ({
  packages: {
    '': { name: 'app' },
    ...Object.fromEntries(Object.entries(versions).map(([k, v]) => [`node_modules/${k}`, { version: v }]))
  }
});

describe('classifyLockfileUpdate', () => {
  it('accepts patch and minor bumps, including transitive ones', () => {
    const result = classifyLockfileUpdate(lock({ a: '1.2.3', b: '2.3.0' }), lock({ a: '1.2.4', b: '2.4.0' }));
    expect(result.safe).toBe(true);
    expect(result.changes).toHaveLength(2);
  });

  it('rejects a major bump anywhere in the lockfile', () => {
    const result = classifyLockfileUpdate(
      lock({ a: '1.2.3', b: '5.2.13' }),
      lock({ a: '1.2.4', b: '6.4.4' })
    );
    expect(result.safe).toBe(false);
    expect(result.breaking.map((c) => c.path)).toEqual(['node_modules/b']);
  });

  it('treats a 0.x minor bump as breaking', () => {
    expect(classifyLockfileUpdate(lock({ a: '0.2.1' }), lock({ a: '0.3.0' })).safe).toBe(false);
    expect(classifyLockfileUpdate(lock({ a: '0.2.1' }), lock({ a: '0.2.5' })).safe).toBe(true);
  });

  it('is not safe when nothing changed, and ignores added or removed packages', () => {
    expect(classifyLockfileUpdate(lock({ a: '1.0.0' }), lock({ a: '1.0.0' })).safe).toBe(false);
    const result = classifyLockfileUpdate(
      lock({ a: '1.0.0', gone: '1.0.0' }),
      lock({ a: '1.0.1', fresh: '9.0.0' })
    );
    expect(result.safe).toBe(true);
    expect(result.changes).toHaveLength(1);
  });
});

describe('classify-lockfile-update CLI --json-out', () => {
  const dirs: string[] = [];
  afterEach(() => {
    for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
  });

  it('writes the classify result JSON for the DeepSeek review gate', () => {
    const dir = mkdtempSync(join(tmpdir(), 'classify-json-'));
    dirs.push(dir);
    const base = join(dir, 'base.json');
    const head = join(dir, 'head.json');
    const out = join(dir, 'out.json');
    writeFileSync(base, JSON.stringify(lock({ a: '1.0.0', b: '0.2.0' })));
    writeFileSync(head, JSON.stringify(lock({ a: '1.0.1', b: '0.3.0' })));
    const script = fileURLToPath(new URL('./classify-lockfile-update.ts', import.meta.url));
    let exit = 0;
    try {
      execFileSync(process.execPath, ['--experimental-strip-types', script, base, head, '--json-out', out], {
        encoding: 'utf8'
      });
    } catch (error) {
      exit = (error as { status?: number }).status ?? 1;
    }
    expect(exit).toBe(1);
    const written = JSON.parse(readFileSync(out, 'utf8'));
    expect(written.safe).toBe(false);
    expect(written.breaking).toEqual([{ path: 'node_modules/b', from: '0.2.0', to: '0.3.0' }]);
    expect(written.changes).toHaveLength(2);
  });
});
