import { describe, expect, it } from 'vitest';
import { classifyLockfileUpdate } from './classify-lockfile-update.mjs';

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
